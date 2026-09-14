import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { requirePermission } from "../../../../lib/staff-access";
import { accessDb } from "../../../../lib/staff-session";
import {
  bankSettlementSchema,
  manageBankSettlement,
} from "../../../../workflows/bank-settlement";
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const venue = req.query.venue_id;
  if (typeof venue !== "string")
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "VENUE_REQUIRED");
  await requirePermission(req, "settlement.close", {
    venueId: venue,
    vendorId: null,
  });
  const db = accessDb(req.scope),
    records = await db("hall_bank_settlement")
      .where({ venue_id: venue })
      .orderBy("created_at", "desc")
      .limit(100);
  const statements = await db("hall_provider_statement as s")
    .join("hall_payment_configuration as c", "c.id", "s.configuration_id")
    .where({ "s.venue_id": venue, "c.mode": "live" })
    .whereNot({ "c.provider": "mock" })
    .orderBy("s.created_at", "desc")
    .limit(100)
    .select("s.id", "s.configuration_id", "s.reference", "s.net_fils");
  res.setHeader("Cache-Control", "no-store");
  res.json({ records, statements });
}
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const data = bankSettlementSchema.safeParse(req.body);
  if (!data.success)
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "INVALID_BANK_EVIDENCE",
    );
  const { result } = await manageBankSettlement(req.scope).run({
    throwOnError: true,
    input: {
      actorType: req.auth_context.actor_type,
      actorId: req.auth_context.actor_id,
      identityId: req.auth_context.auth_identity_id,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
      data: data.data,
    },
  });
  res.json(result);
}
