import { randomUUID } from "node:crypto";
import { z } from "zod";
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
import { payloadHash } from "../lib/canonical-json";
import { cashierMenuHash } from "../lib/cashier-menu";
import { captureLedger } from "./ledger-posting";
export const cashierCommandSchema = z.discriminatedUnion("action", [
  z
    .object({
      action: z.literal("enable"),
      venue_id: z.string().max(100),
      vendor_id: z.string().max(100),
      key: z.string().uuid(),
      reason: z.string().trim().min(10).max(1000),
    })
    .strict(),
  z
    .object({
      action: z.literal("collect"),
      id: z.string().max(100),
      key: z.string().uuid(),
      version: z.number().int().positive(),
      amount_fils: z.number().int().positive(),
      method: z.enum(["cash", "card_terminal"]),
    })
    .strict(),
]);
type Input = {
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
  data: z.infer<typeof cashierCommandSchema>;
};
const conflict = (code: string) =>
  new MedusaError(MedusaError.Types.CONFLICT, code);
const step = createStep(
  "hall-cashier-command",
  async (input: Input, { container }) => {
    const d = cashierCommandSchema.parse(input.data),
      actor = `${input.actorType}:${input.actorId}`,
      db = accessDb(container);
    const result = await db.transaction(async (trx) => {
      const principal = await loadPrincipal(
        container,
        input.actorType,
        input.actorId,
        input.mfaVerified,
      );
      if (d.action === "enable") {
        if (
          !canAccess(principal, "venue.manage", {
            venueId: d.venue_id,
            vendorId: null,
          })
        )
          throw forbidden();
        await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
          `hall-venue:${d.venue_id}`,
        ]);
        await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
          `hall-menu:${d.vendor_id}`,
        ]);
        const scope = `cashier-enable:${d.vendor_id}`,
          requestHash = payloadHash({ actor, ...d });
        const prior = await trx("hall_order_command")
          .where({ scope_id: scope, command_key: d.key })
          .first();
        if (prior) {
          if (prior.request_hash !== requestHash)
            throw conflict("IDEMPOTENCY_PAYLOAD_CHANGED");
          return prior.result;
        }
        const vendor = await trx("hall_vendor")
          .where({ id: d.vendor_id, venue_id: d.venue_id, active: true })
          .whereNull("deleted_at")
          .first();
        if (!vendor) throw forbidden();
        if (
          !(await trx("hall_vendor_menu")
            .where({ vendor_id: d.vendor_id, venue_id: d.venue_id })
            .whereNull("deleted_at")
            .first())
        )
          throw conflict("MENU_REQUIRED");
        const items = await trx("hall_food_item")
          .where({ vendor_id: d.vendor_id, active: true })
          .whereNull("deleted_at");
        if (
          !items.length ||
          items.some(
            (i) => !Number.isSafeInteger(i.price_fils) || i.price_fils <= 0,
          )
        )
          throw conflict("PRICED_MENU_REQUIRED");
        const hash = cashierMenuHash(items);
        await trx("hall_vendor_menu")
          .where({ vendor_id: d.vendor_id, venue_id: d.venue_id })
          .update({
            checkout_mode: "cashier",
            cashier_menu_hash: hash,
            closed: false,
            paused_until: null,
            updated_at: new Date(),
          });
        await trx("hall_venue_profile")
          .where({ venue_id: d.venue_id })
          .update({
            ordering_open: true,
            closure_message: "",
            updated_at: new Date(),
          });
        await trx("hall_payment_configuration")
          .where({ venue_id: d.venue_id, vendor_id: d.vendor_id })
          .update({ active: false, updated_at: new Date() });
        await trx("hall_operation_audit").insert({
          id: `hoau_${randomUUID()}`,
          venue_id: d.venue_id,
          actor_id: actor,
          action: "cashier.enabled",
          target_id: d.vendor_id,
          reason: d.reason,
          detail: JSON.stringify({
            menu_hash: hash,
            priced_items: items.length,
            online_payment: false,
            unresolved_imports_orderable: false,
          }),
        });
        const result = { enabled: true, menu_hash: hash };
        await trx("hall_order_command").insert({
          id: `hoc_${randomUUID()}`,
          scope_id: scope,
          command_key: d.key,
          request_hash: requestHash,
          result: JSON.stringify(result),
        });
        return result;
      }
      const order = await trx("hall_master_order")
        .where({ id: d.id })
        .forUpdate()
        .first();
      if (!order || order.payment_method !== "cashier") throw forbidden();
      const vendors = await trx("hall_vendor_order")
        .where({ master_id: order.id })
        .forUpdate();
      if (
        vendors.length !== 1 ||
        !canAccess(principal, "cashier.collect", {
          venueId: order.venue_id,
          vendorId: vendors[0].vendor_id,
        })
      )
        throw forbidden();
      const hash = payloadHash({ actor, ...d }),
        old = await trx("hall_order_command")
          .where({ scope_id: order.id, command_key: d.key })
          .first();
      if (old) {
        if (old.request_hash !== hash)
          throw conflict("IDEMPOTENCY_PAYLOAD_CHANGED");
        return old.result;
      }
      if (order.payment_status !== "unpaid" || order.version !== d.version)
        throw conflict("ORDER_CHANGED_REFRESH");
      if (
        d.amount_fils !== order.amount_fils ||
        vendors.some((v) => ["CANCELLED", "REJECTED"].includes(v.status))
      )
        throw conflict("CASHIER_AMOUNT_CHANGED");
      const pendingAttempt = await trx("hall_payment_attempt")
        .where({ id: order.attempt_id, provider: "cashier", status: "pending" })
        .forUpdate()
        .first();
      if (!pendingAttempt) throw conflict("PAYMENT_ALREADY_CHANGED");
      const now = new Date(),
        values = {
          payment_status: "paid",
          paid_at: now,
          version: order.version + 1,
          updated_at: now,
          ...(order.status === "PLACED" ? { status: "PAID" } : {}),
        };
      await trx("hall_payment_attempt")
        .where({ id: order.attempt_id, provider: "cashier" })
        .update({ status: "captured", captured_at: now, updated_at: now });
      await trx("hall_master_order").where({ id: order.id }).update(values);
      const attempt = await trx("hall_payment_attempt")
        .where({ id: order.attempt_id })
        .first();
      await captureLedger(trx, { ...order, ...values }, attempt);
      await trx("hall_order_audit").insert({
        id: `hoa_${randomUUID()}`,
        venue_id: order.venue_id,
        master_id: order.id,
        attempt_id: order.attempt_id,
        actor_id: actor,
        event: "cashier.payment_collected",
        reason: "Cashier confirmed full payment received in person",
        metadata: JSON.stringify({
          method: d.method,
          amount_fils: d.amount_fils,
        }),
      });
      const result = {
        id: order.id,
        payment_status: "paid",
        version: values.version,
      };
      await trx("hall_order_command").insert({
        id: `hoc_${randomUUID()}`,
        scope_id: order.id,
        command_key: d.key,
        request_hash: hash,
        result: JSON.stringify(result),
      });
      return result;
    });
    return new StepResponse(result);
  },
);
export const cashierCommand = createWorkflow(
  { name: "hall-cashier-command", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
