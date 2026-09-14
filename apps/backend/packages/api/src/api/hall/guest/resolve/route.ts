import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { resolveQr } from "../../../../workflows/resolve-qr";
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const token = (req.body as { token?: unknown })?.token;
  if (typeof token !== "string" || !/^[A-Za-z0-9_-]{43}$/.test(token))
    throw new MedusaError(MedusaError.Types.NOT_FOUND, "QR_UNAVAILABLE");
  const { result } = await resolveQr(req.scope).run({ input: token });
  res.setHeader("Cache-Control", "no-store");
  res.json(result);
}
