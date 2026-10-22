import { listPagination } from "../../../../lib/list-pagination";
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { requirePermission } from "../../../../lib/staff-access";
import { operationalOverview } from "../../../../lib/operational-overview";
import { operationalCommandSchema } from "../../../../lib/operational-schema";
import { operationalCommand } from "../../../../workflows/operational-command";
import { dubaiDay } from "../../../../lib/settlement-report";
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<Awaited<ReturnType<typeof operationalOverview>>>,
) {
  const { venue_id, date, cursor } = req.query;
  if (
    typeof venue_id !== "string" ||
    typeof date !== "string" ||
    (cursor !== undefined && typeof cursor !== "string")
  )
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "VENUE_DATE_REQUIRED",
    );
  try {
    dubaiDay(date);
  } catch {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "INVALID_REPORT_DATE",
    );
  }
  await requirePermission(req, "audit.read", {
    venueId: venue_id,
    vendorId: null,
  });
  res.setHeader("Cache-Control", "no-store");
  res.json(
    await operationalOverview(
      req.scope,
      venue_id,
      date,
      cursor as string | undefined,
      { ...listPagination(req.query), status: typeof req.query.status === "string" ? req.query.status : "", vendor: typeof req.query.vendor_id === "string" ? req.query.vendor_id : "" },
    ),
  );
}
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const d = operationalCommandSchema.safeParse(req.body);
  if (!d.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_OPERATION");
  const { result } = await operationalCommand(req.scope).run({
    throwOnError: true,
    input: {
      actorType: req.auth_context.actor_type,
      actorId: req.auth_context.actor_id,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
      data: d.data,
    },
  });
  res.json(result);
}
