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
import { reauthenticatePaymentAdmin } from "../lib/payments/reauthenticate";
import {
  encryptPaymentSecret,
  secretFingerprint,
} from "../lib/payments/secrets";
import {
  stripeBillingCommandSchema,
  type StripeBillingCommand,
} from "../lib/payments/stripe-billing";
import { payloadHash } from "../lib/canonical-json";

type Input = {
  actorType: string;
  actorId: string;
  identityId: string;
  mfaVerified: boolean;
  data: StripeBillingCommand;
};
const conflict = () =>
  new MedusaError(MedusaError.Types.CONFLICT, "STRIPE_CONFIGURATION_CHANGED");
const step = createStep(
  "hall-stripe-billing-configuration",
  async (input: Input, { container }) => {
    const permission = async () => {
      const principal = await loadPrincipal(
        container,
        input.actorType,
        input.actorId,
        input.mfaVerified,
      );
      if (
        !canAccess(principal, "platform.manage", {
          venueId: null,
          vendorId: null,
        })
      )
        throw forbidden();
    };
    await permission();
    const parsed = stripeBillingCommandSchema.safeParse(input.data);
    if (!parsed.success)
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "INVALID_STRIPE_CONFIGURATION",
      );
    const d = parsed.data,
      db = accessDb(container),
      actor = `${input.actorType}:${input.actorId}`;
    // Limit password attempts per identity as well as the HTTP IP rate limit.
    const window = Math.floor(Date.now() / 900000);
    const attempts = await db.raw(
      "insert into hall_auth_limit (id, attempts, expires_at) values (?, 1, ?) on conflict (id) do update set attempts = hall_auth_limit.attempts + 1 returning attempts",
      [
        payloadHash({
          purpose: "stripe-reauth",
          identity: input.identityId,
          window,
        }),
        new Date((window + 1) * 900000),
      ],
    );
    if (attempts.rows[0].attempts > 20)
      throw new MedusaError(MedusaError.Types.NOT_ALLOWED, "TRY_AGAIN_LATER");
    await reauthenticatePaymentAdmin(container, input.identityId, d.password);
    const c = d.command;
    const configurationId = `stripe_${d.mode}`;
    if (
      c.action === "save" &&
      c.secret &&
      !new RegExp(`^(sk|rk)_${d.mode === "live" ? "live" : "test"}_`).test(
        c.secret,
      )
    )
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "INVALID_STRIPE_CONFIGURATION",
      );
    const hash = payloadHash({
      actor,
      mode: d.mode,
      expected_version: d.expected_version,
      reason: d.reason,
      command:
        c.action === "save"
          ? {
              action: c.action,
              key_id: c.key_id,
              secret: c.secret ? secretFingerprint(c.secret) : null,
              webhook_secret: c.webhook_secret
                ? secretFingerprint(c.webhook_secret)
                : null,
            }
          : c,
    });
    const result = await db.transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        configurationId,
      ]);
      await permission();
      const previous = await trx("hall_stripe_billing_command")
        .where({ id: d.key })
        .first();
      if (previous) {
        if (previous.request_hash !== hash) throw conflict();
        return { version: previous.version };
      }
      const old = await trx("hall_stripe_billing_configuration")
        .where({ id: configurationId })
        .first();
      if ((old?.version || 0) !== d.expected_version) throw conflict();
      if (c.action === "save" && !c.secret && !old?.secret_ciphertext)
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          "STRIPE_SECRET_REQUIRED",
        );
      if (c.action === "save" && c.key_id !== (old?.key_id || "") && !c.secret)
        throw new MedusaError(
          MedusaError.Types.INVALID_DATA,
          "REPLACEMENT_SECRET_REQUIRED",
        );
      if (
        c.action === "clear" &&
        (await trx("hall_billing_account")
          .where({ mode: d.mode })
          .whereNotNull("stripe_subscription_id")
          .whereNotIn("status", ["canceled", "incomplete_expired"])
          .first())
      )
        throw new MedusaError(
          MedusaError.Types.CONFLICT,
          "STRIPE_ACTIVE_SUBSCRIPTIONS",
        );
      const version = d.expected_version + 1;
      const values =
        c.action === "clear"
          ? {
              key_id: "",
              secret_ciphertext: null,
              secret_fingerprint: null,
              webhook_ciphertext: null,
              webhook_fingerprint: null,
            }
          : {
              key_id: c.key_id,
              secret_ciphertext: c.secret
                ? encryptPaymentSecret(c.secret, `${configurationId}:api`)
                : old.secret_ciphertext,
              secret_fingerprint: c.secret
                ? secretFingerprint(c.secret)
                : old.secret_fingerprint,
              webhook_ciphertext: c.webhook_secret
                ? encryptPaymentSecret(
                    c.webhook_secret,
                    `${configurationId}:webhook`,
                  )
                : old?.webhook_ciphertext || null,
              webhook_fingerprint: c.webhook_secret
                ? secretFingerprint(c.webhook_secret)
                : old?.webhook_fingerprint || null,
            };
      await trx("hall_stripe_billing_configuration")
        .insert({ id: configurationId, version, ...values })
        .onConflict("id")
        .merge({ version, ...values, updated_at: new Date() });
      await trx("hall_stripe_billing_command").insert({
        id: d.key,
        actor_key: actor,
        request_hash: hash,
        action: c.action,
        reason: d.reason,
        version,
        metadata: JSON.stringify({
          mode: d.mode,
          secret_changed: c.action === "clear" || !!c.secret,
          webhook_changed: c.action === "clear" || !!c.webhook_secret,
        }),
      });
      return { version };
    });
    return new StepResponse(result);
  },
);

// Secrets and reauthentication passwords must never be persisted as workflow input.
export const manageStripeBillingConfiguration = createWorkflow(
  { name: "hall-manage-stripe-billing-configuration", store: false },
  (input: Input) => new WorkflowResponse(step(input)),
);
