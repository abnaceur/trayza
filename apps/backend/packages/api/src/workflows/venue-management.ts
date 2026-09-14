import { randomBytes, randomUUID, createHash } from "node:crypto";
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
import { venueCommandSchema, type VenueCommand } from "../lib/venue-schema";
type Input = {
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
  data: VenueCommand;
};
const conflict = () =>
  new MedusaError(MedusaError.Types.CONFLICT, "RECORD_CHANGED_REFRESH");
const change = createStep(
  "hall-venue-atomic-change",
  async (input: Input, { container }) => {
    const parsed = venueCommandSchema.safeParse(input.data);
    if (!parsed.success)
      throw new MedusaError(
        MedusaError.Types.INVALID_DATA,
        "INVALID_VENUE_COMMAND",
      );
    const data = parsed.data,
      c = data.command;
    const result = await accessDb(container).transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?, 0))", [
        `hall-venue:${data.venue_id}`,
      ]);
      const principal = await loadPrincipal(
        container,
        input.actorType,
        input.actorId,
        input.mfaVerified,
      );
      if (
        !canAccess(
          principal,
          c.type === "profile" ? "venue.manage" : "tables.manage",
          { venueId: data.venue_id, vendorId: null },
        )
      )
        throw forbidden();
      const venue = await trx("hall_venue")
        .where({ id: data.venue_id })
        .whereNull("deleted_at")
        .first();
      if (!venue) throw forbidden();
      // Only verified platform administrators may prepare unpublished halls.
      // Venue assignments remain suspended while their hall is inactive.
      if (!venue.active) {
        if (!canAccess(principal, "platform.manage", { venueId: null, vendorId: null }))
          throw forbidden();
        if (c.type === "profile" && c.ordering_open)
          throw new MedusaError(MedusaError.Types.INVALID_DATA, "DRAFT_HALL_MUST_REMAIN_CLOSED");
      }
      const requestHash = createHash("sha256")
        .update(JSON.stringify(data))
        .digest("hex");
      const existing = await trx("hall_command")
        .where({
          venue_id: data.venue_id,
          actor_id: input.actorId,
          command_key: data.key,
        })
        .first();
      if (existing) {
        if (existing.request_hash !== requestHash) throw conflict();
        return existing.result;
      }
      let row: any;
      if (c.type === "profile") {
        const profile = await trx("hall_venue_profile")
          .where({ venue_id: data.venue_id })
          .first();
        if ((profile?.version || 1) !== c.version) throw conflict();
        const { type, version, name, ...settings } = c;
        const vendorIds = (
          await trx("hall_vendor").where({ venue_id: venue.id })
        ).map((v) => v.id);
        const items = await trx("hall_food_item")
          .whereIn("vendor_id", vendorIds)
          .where({ active: true })
          .whereNull("deleted_at");
        if (
          items.some(
            (i) =>
              !c.allowed_vat_bps.includes(i.vat_bps) ||
              (c.price_tax_mode === "included" && !i.price_includes_vat) ||
              (c.price_tax_mode === "excluded" && i.price_includes_vat),
          )
        )
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "EXISTING_MENU_TAX_CONFLICT",
          );
        if (
          c.logo_asset_id &&
          !(await trx("hall_food_asset")
            .where({ id: c.logo_asset_id })
            .whereIn("vendor_id", vendorIds)
            .whereNull("deleted_at")
            .first())
        )
          throw new MedusaError(
            MedusaError.Types.INVALID_DATA,
            "VENUE_LOGO_REQUIRED",
          );
        const values = {
          ...settings,
          hours: JSON.stringify(c.hours),
          allowed_vat_bps: JSON.stringify([...new Set(c.allowed_vat_bps)]),
          version: version + 1,
          updated_at: new Date(),
        };
        if (profile)
          [row] = await trx("hall_venue_profile")
            .where({ id: profile.id })
            .update(values)
            .returning("*");
        else
          [row] = await trx("hall_venue_profile")
            .insert({
              id: `hvp_${randomUUID()}`,
              venue_id: venue.id,
              ...values,
            })
            .returning("*");
        await trx("hall_venue")
          .where({ id: venue.id })
          .update({ name, updated_at: new Date() });
      } else if (c.type === "zone" || c.type === "table") {
        const table = c.type === "zone" ? "hall_seating_zone" : "hall_table";
        const { type, id, version, ...values } = c;
        if (c.type === "table") {
          const zoneId = c.zone_id;
          if (
            !(await trx("hall_seating_zone")
              .where({ id: zoneId, venue_id: venue.id, active: true })
              .whereNull("deleted_at")
              .first())
          )
            throw new MedusaError(
              MedusaError.Types.INVALID_DATA,
              "ACTIVE_ZONE_REQUIRED",
            );
        }
        const labelField = type === "zone" ? "name" : "label";
        const duplicate = await trx(table)
          .where({
            venue_id: venue.id,
            [labelField]: (values as any)[labelField],
          })
          .whereNull("deleted_at")
          .modify((q) => {
            if (id) q.whereNot({ id });
          })
          .first();
        if (duplicate)
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "LABEL_ALREADY_USED",
          );
        if (id) {
          const old = await trx(table)
            .where({ id, venue_id: venue.id })
            .whereNull("deleted_at")
            .first();
          if (!old || old.version !== version) throw conflict();
          [row] = await trx(table)
            .where({ id })
            .update({
              ...values,
              version: old.version + 1,
              updated_at: new Date(),
            })
            .returning("*");
        } else
          [row] = await trx(table)
            .insert({
              id: `h${type}_${randomUUID()}`,
              venue_id: venue.id,
              ...values,
            })
            .returning("*");
      } else {
        const table = await trx("hall_table")
          .where({ id: c.table_id, venue_id: venue.id })
          .whereNull("deleted_at")
          .first();
        if (!table || table.version !== c.version) throw conflict();
        if (
          c.type === "qr.rotate" &&
          (!table.active ||
            (c.expires_at && new Date(c.expires_at).getTime() <= Date.now()))
        )
          throw new MedusaError(
            MedusaError.Types.INVALID_DATA,
            "ACTIVE_TABLE_AND_FUTURE_EXPIRY_REQUIRED",
          );
        await trx("hall_qr_code")
          .where({ table_id: table.id })
          .whereNull("revoked_at")
          .update({ revoked_at: new Date(), updated_at: new Date() });
        if (c.type === "qr.rotate")
          await trx("hall_qr_code").insert({
            id: `hqr_${randomUUID()}`,
            venue_id: venue.id,
            table_id: table.id,
            token: randomBytes(32).toString("base64url"),
            expires_at: c.expires_at,
            created_by: input.actorId,
          });
        [row] = await trx("hall_table")
          .where({ id: table.id })
          .update({ version: table.version + 1, updated_at: new Date() })
          .returning("*");
      }
      const result = { id: row.id, version: row.version };
      await trx("hall_operation_audit").insert({
        id: `hoa_${randomUUID()}`,
        venue_id: venue.id,
        actor_id: input.actorId,
        action: c.type,
        target_id: row.id,
        reason: data.reason,
        detail: JSON.stringify(result),
      });
      await trx("hall_command").insert({
        id: `hc_${randomUUID()}`,
        venue_id: venue.id,
        actor_id: input.actorId,
        command_key: data.key,
        request_hash: requestHash,
        result: JSON.stringify(result),
      });
      return result;
    });
    // The DB transaction commits the change, version, audit and replay result together.
    return new StepResponse(result);
  },
);
export const manageVenue = createWorkflow(
  { name: "hall-manage-venue", store: false },
  function (input: Input) {
    return new WorkflowResponse(change(input));
  },
);
