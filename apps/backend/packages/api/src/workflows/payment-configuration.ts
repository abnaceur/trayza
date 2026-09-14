import { randomUUID } from "node:crypto";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { MedusaError } from "@medusajs/framework/utils";
import { accessDb } from "../lib/staff-session";
import { loadPrincipal, forbidden } from "../lib/staff-access";
import { canAccess } from "../modules/hall-access/policy";
import { paymentCommandSchema } from "../lib/payments/schema";
import {
  encryptPaymentSecret,
  resolvePaymentSecret,
  secretFingerprint,
} from "../lib/payments/secrets";
import { configuredAdapter } from "../lib/payments/registry";
import { reauthenticatePaymentAdmin } from "../lib/payments/reauthenticate";
import { payloadHash } from "../lib/canonical-json";
import { providerPolicy, providerAllowed } from "../lib/payments/provider-policy";
import type { z } from "zod";
type Input = {
  actorType: string;
  actorId: string;
  identityId: string;
  mfaVerified: boolean;
  data: z.infer<typeof paymentCommandSchema>;
};
const invalid = (code: string) =>
    new MedusaError(MedusaError.Types.INVALID_DATA, code),
  conflict = (code: string) =>
    new MedusaError(MedusaError.Types.CONFLICT, code);
const step = createStep(
  "hall-payment-configuration",
  async (input: Input, { container }) => {
    const parsed = paymentCommandSchema.safeParse(input.data);
    if (!parsed.success) throw invalid("INVALID_PAYMENT_CONFIGURATION");
    const d = parsed.data,
      db = accessDb(container),
      scope = { venueId: d.venue_id, vendorId: null },
      actor = `${input.actorType}:${input.actorId}`;
    const target = d.command.action === "save" ? { vendor_id: d.command.vendor_id } :
      d.command.action === "policy" ? null : await db("hall_payment_configuration").where({ id: d.command.id, venue_id: d.venue_id }).first();
    let administrator = false;
    const permission = async () => {
      const p = await loadPrincipal(
        container,
        input.actorType,
        input.actorId,
        input.mfaVerified,
      );
      administrator = canAccess(p, "payments.configure", scope);
      if (!administrator && (!target?.vendor_id || d.command.action === "activate" || d.command.action === "policy" ||
        !canAccess(p, "payments.setup", { ...scope, vendorId: target.vendor_id }))) throw forbidden();
      if (!administrator && !(await providerPolicy(db, d.venue_id)).vendor_setup_enabled) throw forbidden();
    };
    await permission();
    await reauthenticatePaymentAdmin(container, input.identityId, d.password);
    let validation: any = null;
    if (d.command.action === "validate") {
      const config = await db("hall_payment_configuration")
        .where({ id: d.command.id, venue_id: d.venue_id })
        .first();
      if (!config) throw forbidden();
      try {
        const adapter = configuredAdapter(container, config),
          local = await adapter.validateConfiguration(),
          health = local.valid
            ? await adapter.healthCheck()
            : { ok: false, code: local.errors[0] };
        validation = {
          valid: local.valid && health.ok,
          code: health.code,
          checked_at: new Date().toISOString(),
        };
      } catch {
        validation = {
          valid: false,
          code: "PROVIDER_CONFIGURATION_UNAVAILABLE",
          checked_at: new Date().toISOString(),
        };
      }
    }
    const result = await db.transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        `hall-venue:${d.venue_id}`,
      ]);
      await permission();
      const { password, ...safeRequest } = d,
        c = d.command,
        hash = payloadHash({
          actor,
          ...safeRequest,
          command:
            c.action === "save"
              ? {
                  ...c,
                  secret: c.secret ? secretFingerprint(c.secret) : undefined,
                }
              : c,
        }),
        old = await trx("hall_payment_command")
          .where({ venue_id: d.venue_id, command_key: d.key })
          .first();
      if (old) {
        if (old.request_hash !== hash)
          throw conflict("IDEMPOTENCY_PAYLOAD_CHANGED");
        return old.result;
      }
      let id: string;
      const policy = await providerPolicy(trx, d.venue_id);
      if (c.action === "policy") {
        if (c.expected_version !== policy.version) throw conflict("PAYMENT_POLICY_CHANGED");
        if (!c.allowed_providers.includes(c.default_provider) || new Set(c.allowed_providers).size !== c.allowed_providers.length)
          throw invalid("INVALID_PROVIDER_POLICY");
        // Disabling a provider cannot strand current checkout creation. Require an explicit account deactivation first.
        if (await trx("hall_payment_configuration").where({ venue_id: d.venue_id, active: true }).whereNot({provider: "mock"}).whereNotIn("provider", c.allowed_providers).first())
          throw conflict("ACTIVE_PROVIDER_IN_USE");
        id = policy.id || `hpp_${randomUUID()}`;
        const values = { allowed_providers: JSON.stringify(c.allowed_providers), default_provider: c.default_provider, vendor_setup_enabled: c.vendor_setup_enabled, version: policy.version + 1, updated_at: new Date() };
        if (policy.id) await trx("hall_payment_policy").where({id}).update(values);
        else await trx("hall_payment_policy").insert({id, venue_id: d.venue_id, ...values});
      } else if (c.action === "save") {
        if (!providerAllowed(policy, c.provider)) throw invalid("PROVIDER_NOT_ALLOWED");
        if (!administrator && c.secret_reference) throw forbidden();
        if (!administrator && (c.settings.invoice_model_approved || c.settings.merchant_model_approved || c.settings.policies_approved || c.settings.methods_confirmed || c.settings.split_approved))
          throw invalid("APPROVALS_REQUIRE_MALL_ADMIN");
        if (c.vendor_id) {
          const vendor = await trx("hall_vendor").where({ id: c.vendor_id, venue_id: d.venue_id }).whereNull("deleted_at").first();
          if (!vendor) throw forbidden();
          if (c.settings.merchant_of_record !== "restaurant" || c.settings.settlement_mode !== "restaurant" ||
            c.settings.commission_bps || c.settings.commission_fixed_fils || c.settings.service_fee_fils ||
            Object.keys(c.settings.vendor_overrides).length)
            throw invalid("RESTAURANT_PAYMENT_MODEL_REQUIRED");
        } else if (c.settings.merchant_of_record === "restaurant" || c.settings.settlement_mode === "restaurant") {
          throw invalid("RESTAURANT_REQUIRED");
        }
        const latest = await trx("hall_payment_configuration")
          .where({ venue_id: d.venue_id })
          .orderBy("version", "desc")
          .first();
        if ((latest?.version || 0) !== c.expected_version)
          throw conflict("PAYMENT_CONFIGURATION_CHANGED");
        if (
          c.provider === "mock" &&
          (c.mode !== "test" || !["venue", "restaurant"].includes(c.settings.settlement_mode))
        )
          throw invalid("MOCK_LIVE_FORBIDDEN");
        id = `hpc_${randomUUID()}`;
        let secret: string | null = null,
          reference: string | null = null;
        const choices = [
          !!c.secret,
          !!c.secret_reference,
          !!c.copy_secret_from,
        ].filter(Boolean).length;
        if (c.provider === "tap") {
          if (choices !== 1) throw invalid("ONE_CREDENTIAL_SOURCE_REQUIRED");
          if (c.copy_secret_from) {
            const source = await trx("hall_payment_configuration")
              .where({
                id: c.copy_secret_from,
                venue_id: d.venue_id,
                provider: "tap",
                mode: c.mode,
                vendor_id: c.vendor_id || null,
              })
              .first();
            if (!source) throw forbidden();
            secret = resolvePaymentSecret(source);
            reference = source.secret_reference;
          } else if (c.secret_reference) {
            reference = c.secret_reference;
            secret = process.env[reference] || null;
          } else secret = c.secret || null;
          if (!secret?.startsWith(`sk_${c.mode}_`))
            throw invalid("CREDENTIAL_MODE_MISMATCH");
          if (!c.merchant_id) throw invalid("MERCHANT_REQUIRED");
        } else if (choices) throw invalid("MOCK_CREDENTIAL_NOT_REQUIRED");
        let checks: any = {};
        if (c.sandbox_evidence_from) {
          const source = await trx("hall_payment_configuration")
            .where({
              id: c.sandbox_evidence_from,
              venue_id: d.venue_id,
              provider: "tap",
              mode: "test",
              vendor_id: c.vendor_id || null,
            })
            .first();
          if (
            c.provider !== "tap" ||
            c.mode !== "live" ||
            !source?.checks.sandbox_capture_verified ||
            !source.checks.sandbox_refund_verified ||
            !source.checks.webhook_verified ||
            source.settings.merchant_legal_name !==
              c.settings.merchant_legal_name ||
            source.settings.settlement_mode !== c.settings.settlement_mode
          )
            throw conflict("SANDBOX_EVIDENCE_REQUIRED");
          checks = {
            sandbox_capture_verified: true,
            sandbox_refund_verified: true,
            webhook_verified: true,
            sandbox_evidence_from: source.id,
          };
        }
        await trx("hall_payment_configuration").insert({
          id,
          venue_id: d.venue_id,
          vendor_id: c.vendor_id || null,
          version: c.expected_version + 1,
          provider: c.provider,
          mode: c.mode,
          merchant_id: c.merchant_id,
          settings: JSON.stringify(c.settings),
          checks: JSON.stringify(checks),
          secret_ciphertext:
            secret && !reference ? encryptPaymentSecret(secret, id) : null,
          secret_reference: reference,
          secret_fingerprint: secret ? secretFingerprint(secret) : null,
          created_by: actor,
        });
      } else {
        id = c.id;
        const config = await trx("hall_payment_configuration")
          .where({ id, venue_id: d.venue_id })
          .forUpdate()
          .first();
        if (!config) throw forbidden();
        if (c.action === "validate")
          await trx("hall_payment_configuration")
            .where({ id })
            .update({
              checks: JSON.stringify({
                ...config.checks,
                connectivity: validation,
              }),
              updated_at: new Date(),
            });
        if (c.action === "activate") {
          if (!providerAllowed(policy, config.provider)) throw invalid("PROVIDER_NOT_ALLOWED");
          const checks = config.checks,
            settings = config.settings;
          if (
            !checks.connectivity?.valid ||
            Date.now() - Date.parse(checks.connectivity.checked_at) > 86400000
          )
            throw conflict("PROVIDER_VALIDATION_REQUIRED");
          if (
            settings.invoice_mode !== "receipt" &&
            (!settings.invoice_model_approved ||
              !settings.merchant_address ||
              !/^\d{15}$/.test(settings.merchant_trn))
          )
            throw conflict("INVOICE_CONFIGURATION_REQUIRED");
          if ((settings.invoice_mode === "restaurant_simplified_tax_invoice" && !config.vendor_id) ||
              (settings.invoice_mode === "venue_simplified_tax_invoice" && config.vendor_id))
            throw conflict("INVOICE_MERCHANT_SCOPE_MISMATCH");
          if (config.provider === "mock") {
            if (process.env.NODE_ENV === "production")
              throw invalid("MOCK_LIVE_FORBIDDEN");
          } else {
            if (!config.vendor_id || settings.merchant_of_record !== "restaurant" || settings.settlement_mode !== "restaurant")
              throw conflict("RESTAURANT_PAYMENT_MODEL_REQUIRED");
            if (
              config.mode === "live" &&
              (!checks.sandbox_capture_verified ||
                !checks.sandbox_refund_verified ||
                !checks.webhook_verified ||
                !settings.merchant_model_approved ||
                !settings.policies_approved ||
                !settings.methods_confirmed ||
                !settings.provider_approval_reference ||
                !settings.merchant_address ||
                settings.terms_version.startsWith("pilot-draft") ||
                settings.merchant_support_email.endsWith(".example"))
            )
              throw conflict("LIVE_ACTIVATION_REQUIREMENTS_MISSING");
            if (settings.settlement_mode === "provider_split")
              throw conflict("SPLIT_APPROVAL_REQUIRED");
          }
          await trx("hall_payment_configuration")
            .where({ venue_id: d.venue_id, vendor_id: config.vendor_id, active: true })
            .update({ active: false, updated_at: new Date() });
          await trx("hall_payment_configuration")
            .where({ id })
            .update({ active: true, updated_at: new Date() });
        }
        if (c.action === "deactivate")
          await trx("hall_payment_configuration")
            .where({ id })
            .update({ active: false, updated_at: new Date() });
      }
      const result = {
        id,
        action: c.action,
        ...(validation ? { validation } : {}),
      };
      await trx("hall_payment_audit").insert({
        id: `hpaudit_${randomUUID()}`,
        venue_id: d.venue_id,
        configuration_id: c.action === "policy" ? null : id,
        actor_key: actor,
        event: `configuration.${c.action}`,
        reason: d.reason,
        metadata: JSON.stringify({
          credential_changed: c.action === "save" && c.provider === "tap",
          ...(c.action === "policy" ? { policy_id: id, allowed_providers: c.allowed_providers, default_provider: c.default_provider, vendor_setup_enabled: c.vendor_setup_enabled } : {}),
        }),
      });
      await trx("hall_payment_command").insert({
        id: `hpcmd_${randomUUID()}`,
        venue_id: d.venue_id,
        command_key: d.key,
        request_hash: hash,
        result: JSON.stringify(result),
      });
      return result;
    });
    return new StepResponse(result);
  },
);
export const managePaymentConfiguration = createWorkflow(
  { name: "hall-manage-payment-configuration", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
