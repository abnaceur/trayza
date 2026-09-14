import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { z } from "zod";
import { MedusaError } from "@medusajs/framework/utils";
import { issueOrderAccess } from "../../../../workflows/order-access";
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const d = z
    .object({ master_id: z.string().min(1).max(100) })
    .strict()
    .safeParse(req.body);
  if (!d.success)
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "INVALID_ORDER_REQUEST",
    );
  const { result } = await issueOrderAccess(req.scope).run({
    throwOnError: true,
    input: {
      master_id: d.data.master_id,
      credential: String(req.headers["x-hall-guest"] || ""),
    },
  });
  res.setHeader("Cache-Control", "no-store");
  res.json(result);
}
