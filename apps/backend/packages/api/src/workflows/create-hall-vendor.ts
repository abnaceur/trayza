import { randomUUID, createHash } from "node:crypto";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { createSellersStep } from "@mercurjs/core/workflows";
import {
  ContainerRegistrationKeys,
  MedusaError,
} from "@medusajs/framework/utils";
import type { CreateSellerDTO } from "@mercurjs/types";
import type { z } from "zod";
import { accessDb } from "../lib/staff-session";
import { loadPrincipal, forbidden } from "../lib/staff-access";
import { canAccess } from "../modules/hall-access/policy";
import { payloadHash } from "../lib/canonical-json";
import { createVendorSchema } from "../lib/operational-schema";
import { provisioningLimit } from "../lib/provisioning-limits";
import { restaurantThemes } from "../lib/restaurant-theme";
const createBareSeller = createWorkflow(
  { name: "hall-create-bare-seller", store: false },
  function (input: { sellers: CreateSellerDTO[] }) {
    return new WorkflowResponse(createSellersStep(input.sellers));
  },
);
type Input = {
  actorType: string;
  actorId: string;
  mfaVerified: boolean;
  data: z.input<typeof createVendorSchema>;
};
const step = createStep(
  "hall-create-vendor",
  async (input: Input, { container }) => {
    const d = createVendorSchema.parse(input.data),
      db = accessDb(container),
      actor = `${input.actorType}:${input.actorId}`,
      hash = payloadHash({ actor, ...d });
    const result = await db.transaction(async (trx) => {
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        `hall-venue:${d.venue_id}`,
      ]);
      const permission = async () => {
        if (
          !canAccess(
            await loadPrincipal(
              container,
              input.actorType,
              input.actorId,
              input.mfaVerified,
            ),
            "venue.manage",
            { venueId: d.venue_id, vendorId: null },
          )
        )
          throw forbidden();
      };
      await permission();
      const old = await trx("hall_command")
        .where({ venue_id: d.venue_id, actor_id: actor, command_key: d.key })
        .first();
      if (old) {
        if (old.request_hash !== hash)
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "IDEMPOTENCY_PAYLOAD_CHANGED",
          );
        return old.result;
      }
      if (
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
        throw new MedusaError(MedusaError.Types.CONFLICT, "VENUE_VENDOR_LIMIT");
      const suffix = createHash("sha256")
          .update(`${d.venue_id}:${d.key}`)
          .digest("hex")
          .slice(0, 24),
        sellerId = `sel_hall_${suffix}`,
        vendorId = `hv_${suffix}`,
        query = container.resolve(ContainerRegistrationKeys.QUERY);
      const { data: existing } = await query.graph(
        {
          entity: "seller",
          fields: ["id", "metadata"],
          filters: { id: sellerId },
        },
        { cache: { enable: false } },
      );
      if (existing.length) {
        if (existing[0].metadata?.hall_provision_hash !== hash)
          throw new MedusaError(
            MedusaError.Types.CONFLICT,
            "IDEMPOTENCY_PAYLOAD_CHANGED",
          );
      } else {
        await createBareSeller(container).run({
          throwOnError: true,
          input: {
            sellers: [
              {
                id: sellerId,
                name: d.name,
                handle: `hall-${suffix}`,
                email: d.email,
                currency_code: "aed",
                status: "open",
                metadata: {
                  hall_provision_hash: hash,
                  hall_venue_id: d.venue_id,
                },
              } as any,
            ],
          },
        });
      }
      await permission();
      await trx("hall_vendor").insert({
        id: vendorId,
        venue_id: d.venue_id,
        seller_id: sellerId,
      });
      await trx("hall_vendor_menu").insert({
        appearance: JSON.stringify({ theme: d.theme, theme_version: 1, accent_color: restaurantThemes[d.theme].accent, logo_id: null, cover_id: null }),
        id: `hvm_${suffix}`,
        venue_id: d.venue_id,
        vendor_id: vendorId,
        name: d.name,
        name_ar: d.name_ar,
        closed: true,
      });
      await trx("hall_vendor_contract").insert({
        id: `hvc_${suffix}`,
        venue_id: d.venue_id,
        vendor_id: vendorId,
        contact_email: d.email,
        contract_reference: d.contract_reference,
        position: d.position,
      });
      const result = { id: vendorId, seller_id: sellerId };
      await trx("hall_operation_audit").insert({
        id: `hoau_${randomUUID()}`,
        venue_id: d.venue_id,
        actor_id: actor,
        action: "vendor.created",
        target_id: vendorId,
        reason: d.reason,
        detail: JSON.stringify({ seller_id: sellerId }),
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
export const createHallVendor = createWorkflow(
  { name: "hall-create-vendor", store: false },
  function (input: Input) {
    return new WorkflowResponse(step(input));
  },
);
