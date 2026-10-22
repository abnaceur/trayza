import { randomUUID, createHash } from "node:crypto";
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
import { menuCommandSchema, type MenuCommand } from "../lib/menu-schema";
import { menuApprovalRequired } from "../lib/menu-review";
import { requireBillingFeature } from "../lib/billing/access";
type Input = {
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
  data: MenuCommand;
};
const invalid = (message: string) =>
  new MedusaError(MedusaError.Types.INVALID_DATA, message);
const conflict = () =>
  new MedusaError(MedusaError.Types.CONFLICT, "MENU_CHANGED_REFRESH");
const change = createStep(
  "hall-menu-atomic-change",
  async (input: Input, { container }) => {
    const parsed = menuCommandSchema.safeParse(input.data);
    if (!parsed.success) throw invalid("INVALID_MENU_COMMAND");
    const d = parsed.data,
      c = d.command;
    const result = await accessDb(container).transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        `hall-venue:${d.venue_id}`,
      ]);
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        `hall-menu:${d.vendor_id}`,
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
          ["service", "availability"].includes(c.type)
            ? "kitchen.update"
            : "menu.manage",
          { venueId: d.venue_id, vendorId: d.vendor_id },
        )
      )
        throw forbidden();
      const vendor = await trx("hall_vendor")
        .where({ id: d.vendor_id, venue_id: d.venue_id, active: true })
        .whereNull("deleted_at")
        .first();
      if (!vendor) throw forbidden();
      if (c.type !== "service" || !c.closed) {
        if (c.type !== "availability" || c.available) await requireBillingFeature(trx, vendor.id, "menu");
      }
      const hash = createHash("sha256").update(JSON.stringify(d)).digest("hex"),
        old = await trx("hall_command")
          .where({
            venue_id: d.venue_id,
            actor_id: input.actorId,
            command_key: d.key,
          })
          .first();
      if (old) {
        if (old.request_hash !== hash) throw conflict();
        return old.result;
      }
      let row: any;
      let becameUnavailable=false;
      if (c.type === "category") {
        const { type, id, version, ...values } = c;
        if (id) {
          const prior = await trx("hall_food_category")
            .where({ id, vendor_id: vendor.id })
            .whereNull("deleted_at")
            .first();
          if (!prior || prior.version !== version) throw conflict();
          [row] = await trx("hall_food_category")
            .where({ id })
            .update({
              ...values,
              version: prior.version + 1,
              updated_at: new Date(),
            })
            .returning("*");
        } else
          [row] = await trx("hall_food_category")
            .insert({
              id: `hfc_${randomUUID()}`,
              vendor_id: vendor.id,
              ...values,
            })
            .returning("*");
      } else if (c.type === "import_dismiss") {
        const source = await trx("hall_menu_import").where({ id: c.id, vendor_id: vendor.id, status: "pending", version: c.version }).whereNull("deleted_at").first();
        if (!source) throw conflict();
        [row] = await trx("hall_menu_import").where({ id: source.id }).update({ status: "dismissed", version: source.version + 1, updated_at: new Date() }).returning("*");
      } else if (c.type === "item") {
        if (c.import_version && !c.import_id) throw invalid("IMPORT_REFERENCE_REQUIRED");
        if (c.import_id && (c.item.id || !c.import_version || !(await trx("hall_menu_import").where({ id: c.import_id, vendor_id: vendor.id, status: "pending", version: c.import_version }).whereNull("deleted_at").first())))
          throw conflict();
        const { id, version, ...values } = c.item;
        const policy = await trx("hall_venue_profile")
          .where({ venue_id: d.venue_id })
          .first();
        if (
          !(policy?.allowed_vat_bps || [0, 500]).includes(values.vat_bps) ||
          (policy?.price_tax_mode === "included" &&
            !values.price_includes_vat) ||
          (policy?.price_tax_mode === "excluded" && values.price_includes_vat)
        )
          throw invalid("VENUE_TAX_POLICY_REQUIRED");
        if (
          !(await trx("hall_food_category")
            .where({ id: values.category_id, vendor_id: vendor.id })
            .whereNull("deleted_at")
            .first())
        )
          throw invalid("VENDOR_CATEGORY_REQUIRED");
        if (
          values.image_id &&
          !(await trx("hall_food_asset")
            .where({ id: values.image_id, vendor_id: vendor.id })
            .whereNull("deleted_at")
            .first())
        )
          throw invalid("VENDOR_IMAGE_REQUIRED");
        const persist = {
          ...values,
          modifiers: JSON.stringify(values.modifiers),
          allergens: JSON.stringify([...new Set(values.allergens)]),
          dietary: JSON.stringify([...new Set(values.dietary)]),
        };
        if (id) {
          const prior = await trx("hall_food_item")
            .where({ id, vendor_id: vendor.id })
            .whereNull("deleted_at")
            .first();
          if (!prior || prior.version !== version) throw conflict();
          becameUnavailable=prior.available && !values.available;
          [row] = await trx("hall_food_item")
            .where({ id })
            .update({
              ...persist,
              version: prior.version + 1,
              updated_at: new Date(),
            })
            .returning("*");
        } else
          [row] = await trx("hall_food_item")
            .insert({
              id: `hfi_${randomUUID()}`,
              vendor_id: vendor.id,
              ...persist,
            })
            .returning("*");
        if (c.import_id)
          await trx("hall_menu_import").where({ id: c.import_id }).update({ status: "imported", item_id: row.id, version: c.import_version! + 1, updated_at: new Date() });
      } else if (c.type === "availability") {
        const prior = await trx("hall_food_item")
          .where({ id: c.id, vendor_id: vendor.id })
          .whereNull("deleted_at")
          .first();
        if (!prior || prior.version !== c.version) throw conflict();
        becameUnavailable=prior.available && !c.available;
        [row] = await trx("hall_food_item")
          .where({ id: prior.id })
          .update({
            available: c.available,
            version: prior.version + 1,
            updated_at: new Date(),
          })
          .returning("*");
      } else if (c.type === "appearance") {
        const prior = await trx("hall_vendor_menu").where({ vendor_id: vendor.id }).whereNull("deleted_at").first();
        if (!prior || prior.version !== c.version) throw conflict();
        if (c.publish && !c.image_rights) throw invalid("IMAGE_RIGHTS_CONFIRMATION_REQUIRED");
        for (const id of [c.appearance.logo_id, c.appearance.cover_id]) {
          if (id && !(await trx("hall_food_asset").where({ id, vendor_id: vendor.id }).whereNull("deleted_at").first())) throw invalid("VENDOR_IMAGE_REQUIRED");
        }
        const appearance = JSON.stringify({ ...c.appearance, theme_version: 1 });
        [row] = await trx("hall_vendor_menu").where({ id: prior.id }).update({
          appearance_draft: appearance,
          ...(c.publish ? { appearance } : {}),
          version: prior.version + 1, updated_at: new Date(),
        }).returning("*");
      } else {
        const prior = await trx("hall_vendor_menu")
          .where({ vendor_id: vendor.id })
          .first();
        if (!prior || prior.version !== c.version) throw conflict();
        const { type, version, ...values } = c;
        if (
          c.type === "profile" &&
          c.logo_id &&
          !(await trx("hall_food_asset")
            .where({ id: c.logo_id, vendor_id: vendor.id })
            .first())
        )
          throw invalid("VENDOR_IMAGE_REQUIRED");
        if (c.type === "service") {
          if (!c.closed && menuApprovalRequired() && !(await trx("hall_menu_review").where({ vendor_id: vendor.id, status: "approved" }).whereNull("deleted_at").first()))
            throw invalid("APPROVED_MENU_REQUIRED");
          for (const time of [c.paused_until, c.temporary_prep_until])
            if (time && new Date(time).getTime() <= Date.now())
              throw invalid("FUTURE_RESUME_TIME_REQUIRED");
          if (
            (c.temporary_prep_minutes === null) !==
            (c.temporary_prep_until === null)
          )
            throw invalid("PREPARATION_OVERRIDE_EXPIRY_REQUIRED");
          if (c.paused_until && !c.pause_reason.trim())
            throw invalid("PAUSE_REASON_REQUIRED");
        }
        [row] = await trx("hall_vendor_menu")
          .where({ id: prior.id })
          .update({
            ...values,
            ...(c.type === "profile"
              ? {
                  hours: JSON.stringify(c.hours),
                  closed_dates: JSON.stringify([...new Set(c.closed_dates)]),
                }
              : {}),
            version: prior.version + 1,
            updated_at: new Date(),
          })
          .returning("*");
      }
      if (!["service", "availability", "appearance"].includes(c.type))
        await trx("hall_menu_review").where({ vendor_id: vendor.id }).update({
          status: "draft", reviewed_by: null, version: trx.raw("version + 1"), updated_at: new Date(),
        });
      const result = { id: row.id, version: row.version };
      await trx("hall_operation_audit").insert({
        id: `hoa_${randomUUID()}`,
        venue_id: d.venue_id,
        actor_id: input.actorId,
        action: `menu.${c.type}`,
        target_id: row.id,
        reason: d.reason,
        detail: JSON.stringify({ ...result, vendor_id: vendor.id, became_unavailable:becameUnavailable, ...(c.type === "appearance" ? { published: c.publish, image_rights: c.image_rights, theme: c.appearance.theme } : {}) }),
      });
      await trx("hall_command").insert({
        id: `hc_${randomUUID()}`,
        venue_id: d.venue_id,
        actor_id: input.actorId,
        command_key: d.key,
        request_hash: hash,
        result: JSON.stringify(result),
      });
      return result;
    });
    return new StepResponse(result);
  },
);
export const manageMenu = createWorkflow(
  { name: "hall-manage-menu", store: false },
  function (input: Input) {
    return new WorkflowResponse(change(input));
  },
);
