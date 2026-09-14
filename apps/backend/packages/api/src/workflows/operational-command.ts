import { randomUUID } from "node:crypto";
import { MedusaError } from "@medusajs/framework/utils";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import type { z } from "zod";
import { accessDb } from "../lib/staff-session";
import { loadPrincipal, forbidden } from "../lib/staff-access";
import { canAccess, type Permission } from "../modules/hall-access/policy";
import { payloadHash } from "../lib/canonical-json";
import { operationalCommandSchema } from "../lib/operational-schema";
import { provisioningLimit } from "../lib/provisioning-limits";
type Input = {
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
  data: z.infer<typeof operationalCommandSchema>;
};
const conflict = (code: string) =>
  new MedusaError(MedusaError.Types.CONFLICT, code);
const step = createStep(
  "hall-operational-command",
  async (input: Input, { container }) => {
    const d = operationalCommandSchema.parse(input.data),
      c = d.command,
      db = accessDb(container),
      actor = `${input.actorType}:${input.actorId}`;
    const result = await db.transaction(async (trx) => {
      if (c.action === "venue_status")
        await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", ["hall:venue-capacity"]);
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        `hall-venue:${d.venue_id}`,
      ]);
      const p = await loadPrincipal(
        container,
        input.actorType,
        input.actorId,
        input.mfaVerified,
      );
      let permission: Permission = "orders.correct",
        vendorId: string | null = null;
      if (c.action === "settings" || c.action === "vendor")
        permission = "venue.manage";
      if (c.action === "venue_status") permission = "platform.manage";
      if (c.action === "refund_request") {
        const v = await trx("hall_vendor_order")
          .where({ id: c.vendor_order_id, venue_id: d.venue_id })
          .first();
        if (!v) throw forbidden();
        vendorId = v.vendor_id;
        permission = "refund.request";
      }
      if (c.action === "test_notification") {
        vendorId = c.vendor_id;
        permission = "kitchen.update";
      }
      if (
        !canAccess(p, permission, {
          venueId: permission === "platform.manage" ? null : d.venue_id,
          vendorId,
        })
      )
        throw forbidden();
      const hash = payloadHash({ actor, ...d }),
        old = await trx("hall_command")
          .where({ venue_id: d.venue_id, actor_id: actor, command_key: d.key })
          .first();
      if (old) {
        if (old.request_hash !== hash)
          throw conflict("IDEMPOTENCY_PAYLOAD_CHANGED");
        return old.result;
      }
      let target = d.venue_id;
      if (c.action === "settings") {
        const old = await trx("hall_operational_settings")
          .where({ venue_id: d.venue_id })
          .forUpdate()
          .first();
        if ((old?.version || 0) !== c.version)
          throw conflict("RECORD_CHANGED_REFRESH");
        const { action, version, ...settings } = c;
        if (old)
          await trx("hall_operational_settings")
            .where({ id: old.id })
            .update({
              ...settings,
              version: version + 1,
              updated_at: new Date(),
            });
        else
          await trx("hall_operational_settings").insert({
            id: `hos_${randomUUID()}`,
            venue_id: d.venue_id,
            ...settings,
          });
      }
      if (c.action === "vendor") {
        target = c.vendor_id;
        const v = await trx("hall_vendor")
          .where({ id: c.vendor_id, venue_id: d.venue_id })
          .first();
        if (!v) throw forbidden();
        const old = await trx("hall_vendor_contract")
          .where({ vendor_id: v.id })
          .forUpdate()
          .first();
        if ((old?.version || 0) !== c.version)
          throw conflict("RECORD_CHANGED_REFRESH");
        if (
          !c.active &&
          (await trx("hall_vendor_order")
            .where({ vendor_id: v.id })
            .whereNotIn("status", [
              "DELIVERED",
              "COLLECTED",
              "REJECTED",
              "CANCELLED",
            ])
            .first())
        )
          throw conflict("VENDOR_HAS_OPEN_ORDERS");
        if (
          c.active &&
          !v.active &&
          Number(
            (
              await trx("hall_vendor")
                .where({ venue_id: d.venue_id, active: true })
                .whereNull("deleted_at")
                .count("* as n")
                .first()
            )?.n,
          ) >= provisioningLimit("HALL_MAX_VENDORS_PER_VENUE")
        )
          throw conflict("VENUE_VENDOR_LIMIT");
        await trx("hall_vendor")
          .where({ id: v.id })
          .update({ active: c.active, updated_at: new Date() });
        const row = {
          contact_email: c.contact_email,
          contract_reference: c.contract_reference,
          position: c.position,
          version: c.version + 1,
          updated_at: new Date(),
        };
        if (old)
          await trx("hall_vendor_contract").where({ id: old.id }).update(row);
        else
          await trx("hall_vendor_contract").insert({
            id: `hvc_${randomUUID()}`,
            venue_id: d.venue_id,
            vendor_id: v.id,
            ...row,
          });
      }
      if (c.action === "table") {
        target = c.master_id;
        const order = await trx("hall_master_order")
            .where({ id: c.master_id, venue_id: d.venue_id })
            .forUpdate()
            .first(),
          table = await trx("hall_table")
            .where({ id: c.table_id, venue_id: d.venue_id, active: true })
            .whereNull("deleted_at")
            .first();
        if (!order || !table) throw forbidden();
        if (order.version !== c.version)
          throw conflict("ORDER_CHANGED_REFRESH");
        if (
          order.fulfillment !== "table_delivery" ||
          (await trx("hall_vendor_order")
            .where({ master_id: order.id })
            .whereIn("status", [
              "OUT_FOR_TABLE_DELIVERY",
              "DELIVERED",
              "COLLECTED",
            ])
            .first())
        )
          throw conflict("DELIVERY_DESTINATION_LOCKED");
        await trx("hall_order_correction").insert({
          id: `hoc_${randomUUID()}`,
          venue_id: d.venue_id,
          master_id: order.id,
          table_id: table.id,
          table_label: table.label,
          table_label_ar: table.label_ar,
          actor_key: actor,
          reason: d.reason,
        });
        await trx("hall_master_order")
          .where({ id: order.id })
          .update({ version: order.version + 1, updated_at: new Date() });
        await trx("hall_order_audit").insert({
          id: `hoa_${randomUUID()}`,
          venue_id: d.venue_id,
          master_id: order.id,
          actor_id: actor,
          event: "order.table_corrected",
          reason: d.reason,
        });
      }
      if (c.action === "refund_request") {
        const v = await trx("hall_vendor_order")
          .where({ id: c.vendor_order_id })
          .first();
        target = `hrr_${randomUUID()}`;
        await trx("hall_refund_request").insert({
          id: target,
          venue_id: d.venue_id,
          vendor_id: v.vendor_id,
          vendor_order_id: v.id,
          master_id: v.master_id,
          requested_by: actor,
          reason: d.reason,
        });
      }
      if (c.action === "resolve_request") {
        target = c.id;
        const changed = await trx("hall_refund_request")
          .where({ id: c.id, venue_id: d.venue_id, status: "open" })
          .update({
            status: "resolved",
            resolved_at: new Date(),
            resolved_by: actor,
            resolution: d.reason,
            updated_at: new Date(),
          });
        if (!changed) throw conflict("REQUEST_ALREADY_RESOLVED");
      }
      if (c.action === "resolve_issue") {
        target = c.id;
        const changed = await trx("hall_fulfillment_issue")
          .where({ id: c.id, venue_id: d.venue_id })
          .whereNull("resolved_at")
          .update({
            resolved_at: new Date(),
            resolved_by: actor,
            updated_at: new Date(),
          });
        if (!changed) throw conflict("ISSUE_ALREADY_RESOLVED");
      }
      if (c.action === "retry_webhook" || c.action === "retry_notification") {
        target = c.id;
        const table =
          c.action === "retry_webhook"
            ? "hall_payment_webhook"
            : "hall_notification";
        if (
          !(await trx(table)
            .where({ id: c.id, venue_id: d.venue_id, status: "failed" })
            .update({
              status: "pending",
              attempts: 0,
              available_at: new Date(),
              error_code: null,
              updated_at: new Date(),
            }))
        )
          throw conflict("EVENT_NOT_FAILED");
      }
      if (c.action === "venue_status") {
        if (
          !(await trx("hall_venue")
            .where({ id: d.venue_id })
            .whereNull("deleted_at")
            .first())
        )
          throw forbidden();
        if (
          !c.active &&
          (await trx("hall_master_order")
            .where({ venue_id: d.venue_id })
            .whereExists(
              trx("hall_vendor_order as open")
                .select("open.id")
                .whereRaw("open.master_id=hall_master_order.id")
                .whereNotIn("open.status", [
                  "DELIVERED",
                  "COLLECTED",
                  "REJECTED",
                  "CANCELLED",
                ]),
            )
            .first())
        )
          throw conflict("VENUE_HAS_OPEN_ORDERS");
        if (
          c.active &&
          Number((await trx("hall_venue")
            .where({ active: true })
            .whereNot({ id: d.venue_id })
            .whereNull("deleted_at")
            .count("* as n")
            .first())?.n) >= provisioningLimit("HALL_MAX_ACTIVE_VENUES")
        )
          throw conflict("ACTIVE_VENUE_LIMIT");
        await trx("hall_venue")
          .where({ id: d.venue_id })
          .update({ active: c.active, updated_at: new Date() });
      }
      const result = { action: c.action, id: target };
      await trx("hall_operation_audit").insert({
        id: `hoau_${randomUUID()}`,
        venue_id: d.venue_id,
        actor_id: actor,
        action: `operations.${c.action}`,
        target_id: target,
        reason: d.reason,
        detail: JSON.stringify({ vendor_id: vendorId }),
      });
      await trx("hall_command").insert({
        id: `hcmd_${randomUUID()}`,
        venue_id: d.venue_id,
        actor_id: actor,
        command_key: d.key,
        request_hash: hash,
        result: JSON.stringify(result),
      });
      return result;
    });
    return new StepResponse(result);
  },
);
export const operationalCommand = createWorkflow(
  { name: "hall-operational-command", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
