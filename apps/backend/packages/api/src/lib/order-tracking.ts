import { financialDocument } from "./financial-document";
import { orderDestinations } from "./order-destinations";
import { createHash } from "node:crypto";
import type { MedusaContainer } from "@medusajs/framework/types";
import { MedusaError } from "@medusajs/framework/utils";
import { accessDb } from "./staff-session";
export async function orderTracking(
  container: MedusaContainer,
  id: string,
  token: string,
) {
  const unavailable = () =>
    new MedusaError(MedusaError.Types.NOT_FOUND, "TRACKING_UNAVAILABLE");
  if (!/^[A-Za-z0-9_-]{43}$/.test(token)) throw unavailable();
  const db = accessDb(container),
    access = await db("hall_tracking_token")
      .where({
        master_id: id,
        token_hash: createHash("sha256").update(token).digest("hex"),
      })
      .whereNull("revoked_at")
      .whereNull("deleted_at")
      .where("expires_at", ">", new Date())
      .first();
  if (!access) throw unavailable();
  return db.transaction(async (trx) => {
    await trx.raw("set transaction isolation level repeatable read read only");
    const order = await trx("hall_master_order").where({ id }).first();
    if (!order) throw unavailable();
    const attempt = await trx("hall_payment_attempt")
        .where({ id: order.attempt_id })
        .first(),
      vendors = await trx("hall_vendor_order as v")
        .leftJoin("hall_vendor_menu as p", "p.vendor_id", "v.vendor_id")
        .where({ "v.master_id": id })
        .orderBy("v.created_at")
        .select("v.*", "p.pickup_instructions", "p.pickup_instructions_ar");
    const settings = await trx("hall_operational_settings")
      .where({ venue_id: order.venue_id })
      .first();
    const destination = (await orderDestinations(trx, [id])).get(id);
    const qr = await trx("hall_qr_code")
      .where({ table_id: destination?.table_id || order.table_id })
      .whereNull("revoked_at")
      .whereNull("deleted_at")
      .where((q) =>
        q.whereNull("expires_at").orWhere("expires_at", ">", new Date()),
      )
      .first();
    const config = attempt.configuration_id
      ? await trx("hall_payment_configuration")
          .where({ id: attempt.configuration_id })
          .select("mode")
          .first()
      : null;
    const refundJournals = await trx("hall_ledger_journal")
      .where({ master_id: id, kind: "refund" })
      .orderBy("created_at");
    const refunds = refundJournals.length
      ? await trx("hall_refund").whereIn(
          "id",
          refundJournals.map((j) => j.refund_id),
        )
      : [];
    return {
      order: {
        document: financialDocument(
          order,
          attempt,
          config?.mode || null,
          refundJournals,
          refunds,
        ),
        id: order.id,
        number: order.number,
        status: order.status,
        refund_status: order.refund_status,
        refunded_fils: order.refunded_fils,
        table_label: destination?.table_label || order.table_label,
        table_label_ar: destination?.table_label_ar || order.table_label_ar,
        fulfillment: order.fulfillment,
        paid_at: order.paid_at,
        placed_at: order.created_at,
        payment_status: order.payment_status,
        payment_method: order.payment_method,
        quote: order.quote,
        amount_fils: order.amount_fils,
        venue_name: attempt.snapshot.venue.name,
        venue_name_ar:
          attempt.snapshot.venue.profile?.name_ar ||
          attempt.snapshot.venue.name,
        demo: attempt.provider !== "cashier" && (attempt.provider === "mock" || config?.mode !== "live"),
        browser_updates: settings?.browser_updates !== false,
        vendors: vendors.map((v) => ({
          id: v.id,
          name: v.vendor_name,
          name_ar: v.vendor_name_ar,
          status: v.status,
          prep_minutes: v.prep_minutes,
          accepted_at: v.accepted_at,
          ready_at: v.ready_at,
          fulfilled_at: v.fulfilled_at,
          lines: v.lines,
          total_fils: v.total_fils,
          refunded_fils: v.refunded_fils,
          pickup_instructions: v.pickup_instructions || "",
          pickup_instructions_ar: v.pickup_instructions_ar || "",
        })),
        reorder_url: qr ? `/q/${qr.token}` : null,
      },
      expires_at: access.expires_at,
      server_time: new Date().toISOString(),
    };
  });
}
