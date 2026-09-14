import type { MedusaContainer } from "@medusajs/framework/types";
import { randomUUID } from "node:crypto";
import { accessDb } from "../../lib/staff-session";
import { guestCart } from "../../workflows/guest-cart";
import { createCheckoutAttempt } from "../../workflows/checkout-attempt";
import { mockPaymentOutcome } from "../../workflows/mock-payment";
import { confirmPayment } from "../../workflows/confirm-payment";
import { routeKitchenOutbox } from "../../workflows/route-kitchen";
export async function trainingOrder(
  c: MedusaContainer,
  mode: "pickup" | "table_delivery" = "table_delivery",
  contact = { name: "Training guest", phone: "", email: "" },
  restaurant: "ember" | "squeeze" | "crumb" = "ember",
) {
  const url = new URL(process.env.DATABASE_URL!);
  if (
    process.env.NODE_ENV === "production" ||
    !["localhost", "127.0.0.1"].includes(url.hostname) ||
    url.port !== "25432"
  )
    throw new Error("LOCAL_TRAINING_ONLY");
  const db = accessDb(c),
    token = (
      await db("hall_qr_code")
        .where({ table_id: "table_courtyard_12" })
        .whereNull("revoked_at")
        .first()
    ).token;
  const { result: boot } = await guestCart(c).run({
    throwOnError: true,
    input: { credential: null, data: { action: "read", token } },
  });
  const credential = boot.issued_token!;
  let { result: view } = await guestCart(c).run({
    throwOnError: true,
    input: {
      credential,
      data: {
        action: "replace",
        token,
        key: randomUUID(),
        cart_id: boot.cart.id,
        version: boot.cart.version,
        fulfillment: mode,
        items: [restaurant].map((slug) => ({
          line_id: randomUUID(),
          item_id: `hfi_${slug}_signature`,
          quantity: 1,
          selected: { size: ["regular"] },
          notes: slug === "ember" ? "No onions" : "",
        })),
      },
    },
  });
  ({ result: view } = await guestCart(c).run({
    throwOnError: true,
    input: {
      credential,
      data: {
        action: "prepare",
        token,
        key: randomUUID(),
        cart_id: view.cart.id,
        version: view.cart.version,
        quote_hash: view.cart.quote.quote_hash,
        contact,
        locale: "en",
        accept_terms: true,
      },
    },
  }));
  const { result: attempt } = await createCheckoutAttempt(c).run({
    throwOnError: true,
    input: {
      credential,
      data: {
        token,
        key: randomUUID(),
        cart_id: view.cart.id,
        version: view.cart.version,
        quote_hash: view.cart.quote.quote_hash,
      },
    },
  });
  await mockPaymentOutcome(c).run({
    throwOnError: true,
    input: { attempt_id: attempt.id, outcome: "captured" },
  });
  const { result: paid } = await confirmPayment(c).run({
    throwOnError: true,
    input: { attempt_id: attempt.id },
  });
  await routeKitchenOutbox(c).run({ throwOnError: true, input: {} });
  return {
    master_id: paid.order_id!,
    number: paid.number!,
    credential,
    token,
    attempt_id: attempt.id,
  };
}
