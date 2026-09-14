import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { reorder, reorderSchema } from "../../../../workflows/reorder";
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const d = reorderSchema.safeParse(req.body);
  if (!d.success)
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_REORDER");
  const credential = req.headers["x-hall-guest"];
  const { result } = await reorder(req.scope).run({
    throwOnError: true,
    input: {
      credential: typeof credential === "string" ? credential : null,
      data: d.data,
    },
  });
  res.setHeader("Cache-Control", "no-store");
  res.json(result);
}
