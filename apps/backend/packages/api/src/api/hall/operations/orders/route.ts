import { listPagination } from "../../../../lib/list-pagination";
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { requirePermission } from "../../../../lib/staff-access";
import { menuId } from "../../../../lib/menu-schema";
import { kitchenOrders } from "../../../../lib/order-reads";
import type { z } from "@medusajs/framework/zod";
import {
  applyOrderCommand,
  orderCommandSchema,
} from "../../../../workflows/order-command";
export async function GET(
  req: AuthenticatedMedusaRequest<{
    venue_id: string;
    vendor_id: string;
    cursor?: string;
  }>,
  res: MedusaResponse,
) {
  const venue = menuId.safeParse(req.query.venue_id),
    vendor = menuId.safeParse(req.query.vendor_id);
  if (!venue.success || !vendor.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "VENDOR_REQUIRED");
  await requirePermission(req, "kitchen.read", {
    venueId: venue.data,
    vendorId: vendor.data,
  });
  res.setHeader("Cache-Control", "no-store");
  const cursor = req.query.cursor;
  if (cursor !== undefined && !menuId.safeParse(cursor).success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_CURSOR");
  res.json({
    ...(await kitchenOrders(
      req.scope,
      venue.data,
      vendor.data,
      cursor as string | undefined,
      { ...listPagination(req.query), status: typeof req.query.status === "string" ? req.query.status : "" },
    )),
    server_time: new Date().toISOString(),
  });
}
export async function POST(
  req: AuthenticatedMedusaRequest<z.infer<typeof orderCommandSchema>>,
  res: MedusaResponse,
) {
  const parsed = orderCommandSchema.safeParse(req.body);
  if (!parsed.success)
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "INVALID_ORDER_COMMAND",
    );
  const { result } = await applyOrderCommand(req.scope).run({
    throwOnError: true,
    input: {
      actorType: req.auth_context.actor_type,
      actorId: req.auth_context.actor_id,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
      data: parsed.data,
    },
  });
  res.json(result);
}
