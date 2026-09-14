import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { cartCommandSchema } from "../../../../lib/cart-schema";
import { guestCart } from "../../../../workflows/guest-cart";
export async function POST(req: MedusaRequest, res: MedusaResponse) {
  const parsed = cartCommandSchema.safeParse(req.body);
  if (!parsed.success)
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "INVALID_CART_COMMAND",
    );
  const credential = req.headers["x-hall-guest"],
    { result } = await guestCart(req.scope).run({
      input: {
        credential: typeof credential === "string" ? credential : null,
        data: parsed.data,
      },
    });
  res.setHeader("Cache-Control", "no-store");
  res.json(result);
}
