import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { z } from "zod";
import { MedusaError } from "@medusajs/framework/utils";
import { orderTracking } from "../../../../lib/order-tracking";
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const d = z
    .object({
      master_id: z.string().min(1).max(100),
      tracking_token: z.string().max(100),
    })
    .strict()
    .safeParse(req.body);
  if (!d.success)
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "INVALID_ORDER_REQUEST",
    );
  res.setHeader("Cache-Control", "no-store");
  res.json(
    await orderTracking(req.scope, d.data.master_id, d.data.tracking_token),
  );
}
