import { randomBytes, randomUUID } from "node:crypto";
import { createStep, createWorkflow, StepResponse, WorkflowResponse } from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";

export function assertDevelopmentOrdering(env = process.env) {
  const database = new URL(env.DATABASE_URL || "postgres://invalid");
  if (env.NODE_ENV !== "development" || env.HALL_ENABLE_MOCK !== "true" ||
      env.HALL_REQUIRE_MENU_APPROVAL === "true" ||
      !["localhost", "127.0.0.1"].includes(database.hostname) || database.port !== "25432")
    throw new Error("Development ordering requires the isolated local database, development mode and mock payments; approval enforcement cannot be bypassed.");
}
const enable = createStep("hall-enable-development-ordering", async (_: void, { container }) => {
  assertDevelopmentOrdering();
  const result = await accessDb(container).transaction(async trx => {
    const results: { venue_id: string; token: string; items: number }[] = [];
    for (const venue_id of ["hall_reem_mall", "hall_al_wahda_mall"]) {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?, 0))", [`hall-venue:${venue_id}`]);
      if (!(await trx("hall_venue").where({ id: venue_id, active: true }).whereNull("deleted_at").first()))
        throw new Error(`Seed ${venue_id} first`);
      const configs = await trx("hall_payment_configuration").where({ venue_id });
      if (configs.some(c => c.provider !== "mock" || c.mode !== "test") || (configs.length && !configs.some(c => c.active)))
        throw new Error(`Refusing to replace existing payment configuration for ${venue_id}`);
      const vendors = await trx("hall_vendor").where({ venue_id, active: true }).whereNull("deleted_at").pluck("id");
      await trx("hall_venue_profile").where({ venue_id }).update({ ordering_open: true,
        closure_message: "Development simulation only — no real payment or restaurant fulfillment.",
        hours: JSON.stringify({}), version: trx.raw("version + 1"), updated_at: new Date() });
      await trx("hall_vendor_menu").whereIn("vendor_id", vendors).whereNull("deleted_at").update({
        closed: false, paused_until: null, pause_reason: "", hours: JSON.stringify({}), closed_dates: JSON.stringify([]),
        version: trx.raw("version + 1"), updated_at: new Date(),
      });
      const items = await trx("hall_food_item").whereIn("vendor_id", vendors).where({ active: true }).whereNull("deleted_at")
        .where("price_fils", ">", 0).update({ available: true, version: trx.raw("version + 1"), updated_at: new Date() });
      const zone_id = `dev_zone_${venue_id}`, table_id = `dev_table_${venue_id}`, qr_id = `dev_qr_${venue_id}`;
      await trx("hall_seating_zone").insert({ id: zone_id, venue_id, name: "Development simulation", name_ar: "محاكاة التطوير" }).onConflict("id").ignore();
      await trx("hall_table").insert({ id: table_id, venue_id, zone_id, label: "Dev table 1", label_ar: "طاولة تطوير ١" }).onConflict("id").ignore();
      await trx("hall_qr_code").insert({ id: qr_id, venue_id, table_id, token: randomBytes(32).toString("base64url"), created_by: "development-cli" }).onConflict("id").ignore();
      const qr = await trx("hall_qr_code").where({ id: qr_id }).first();
      if (qr.revoked_at || qr.deleted_at || (qr.expires_at && new Date(qr.expires_at) <= new Date()))
        throw new Error("Development QR was revoked or expired; rotate it through venue management.");
      await trx("hall_operation_audit").insert({ id: `hoa_${randomUUID()}`, venue_id, actor_id: "development-cli",
        action: "development.ordering_enabled", target_id: venue_id, reason: "User authorized local mock-payment ordering",
        detail: JSON.stringify({ items, vendors: vendors.length, provider: "mock", approvals_created: false }) });
      results.push({ venue_id, token: qr.token, items });
    }
    return results;
  });
  return new StepResponse(result);
});
export const enableDevelopmentOrdering = createWorkflow("hall-enable-development-ordering", function () {
  return new WorkflowResponse(enable());
});
