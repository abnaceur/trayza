import { randomUUID, createHash } from "node:crypto";
import { z } from "zod";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { MedusaError } from "@medusajs/framework/utils";
import { accessDb } from "../lib/staff-session";
import { qrContext } from "../lib/qr-context";
import { quoteCart } from "../lib/cart-quote";
import { payloadHash } from "../lib/canonical-json";
import { assertMockAllowed } from "../lib/payments/mock";
import { restaurantPaymentConfiguration } from "../lib/payments/restaurant-configuration";
const schema = z
  .object({
    token: z.string().regex(/^[A-Za-z0-9_-]{43}$/),
    cart_id: z.string().max(100),
    key: z.string().uuid(),
    version: z.number().int().positive(),
    quote_hash: z.string().length(64),
  })
  .strict();
const err = (code: string) => new MedusaError(MedusaError.Types.CONFLICT, code);
export type CheckoutInput = {
  credential: string;
  data: z.infer<typeof schema>;
};
const step = createStep(
  "hall-checkout-attempt",
  async (input: CheckoutInput, { container }) => {
    const parsed = schema.safeParse(input.data);
    if (!parsed.success)
      throw new MedusaError(MedusaError.Types.INVALID_DATA, "INVALID_CHECKOUT");
    const d = parsed.data,
      db = accessDb(container);
    const result = await db.transaction(async (trx) => {
      let context = await qrContext(trx, d.token);
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        `hall-venue:${context.venue.id}`,
      ]);
      context = await qrContext(trx, d.token);
      const session = await trx("hall_guest_session")
        .where({
          token_hash: createHash("sha256")
            .update(input.credential)
            .digest("hex"),
        })
        .where("expires_at", ">", new Date())
        .whereNull("deleted_at")
        .first();
      const cart =
        session &&
        (await trx("hall_guest_cart")
          .where({
            id: d.cart_id,
            session_id: session.id,
            table_id: context.table.id,
            venue_id: context.venue.id,
          })
          .whereNull("deleted_at")
          .forUpdate()
          .first());
      if (!cart)
        throw new MedusaError(
          MedusaError.Types.UNAUTHORIZED,
          "GUEST_SESSION_REQUIRED",
        );
      const hash = payloadHash(d),
        old = await trx("hall_payment_attempt")
          .where({ cart_id: cart.id, command_key: d.key })
          .first();
      if (old) {
        if (old.request_hash !== hash) throw err("IDEMPOTENCY_PAYLOAD_CHANGED");
        return old;
      }
      const unresolved = await trx("hall_payment_attempt")
        .where({ cart_id: cart.id })
        .whereIn("status", ["created", "pending", "captured", "review"])
        .first();
      if (unresolved) return unresolved;
      if (
        cart.status !== "open" ||
        cart.version !== d.version ||
        new Date(cart.expires_at).getTime() <= Date.now()
      )
        throw err("CART_CHANGED_REFRESH");
      const quote = await quoteCart(container, cart, d.token, trx);
      if (quote.issues.includes("SINGLE_RESTAURANT_REQUIRED"))
        throw new MedusaError(MedusaError.Types.INVALID_DATA, "SINGLE_RESTAURANT_REQUIRED");
      const cashier = quote.payment_method === "cashier";
      const config = cashier ? null : await restaurantPaymentConfiguration(trx, cart.venue_id,
        quote.vendors.length === 1 ? quote.vendors[0].id : null);
      if (!config && !cashier) {
        if (
          await trx("hall_payment_configuration")
            .where({ venue_id: cart.venue_id })
            .first()
        )
          throw err("PAYMENT_PROVIDER_NOT_CONFIGURED");
        assertMockAllowed();
      }
      const provider = cashier ? "cashier" : config?.provider || "mock";
      if (provider === "mock") assertMockAllowed();
      if (
        !context.ordering_open ||
        !quote.valid ||
        !quote.lines.length ||
        quote.total_fils <= 0
      )
        throw err("CART_NOT_ORDERABLE");
      if (
        !cart.terms_accepted_at ||
        cart.quote.quote_hash !== quote.quote_hash ||
        quote.quote_hash !== d.quote_hash
      )
        throw err("PRICE_CHANGED_REVIEW");
      const id = `hpa_${randomUUID()}`,
        external = provider === "mock" ? `mock_${id}` : null;
      const snapshot = {
        quote,
        payment: config
          ? { configuration_id: config.id, vendor_id: quote.vendors[0].id, settings: config.settings }
          : null,
        table: {
          id: context.table.id,
          label: context.table.label,
          label_ar: context.table.label_ar,
        },
        venue: {
          id: context.venue.id,
          name: context.venue.name,
          profile: context.profile,
        },
        guest: {
          name: cart.guest_name,
          phone: cart.phone,
          email: cart.receipt_email,
          locale: cart.locale,
        },
        terms: {
          version: cart.terms_version,
          accepted_at: cart.terms_accepted_at,
        },
        scanned_at: cart.scanned_at,
      };
      const [attempt] = await trx("hall_payment_attempt")
        .insert({
          id,
          cart_id: cart.id,
          session_id: session.id,
          venue_id: cart.venue_id,
          provider,
          configuration_id: config?.id || null,
          status: provider === "mock" || cashier ? "pending" : "created",
          external_id: external,
          amount_fils: quote.total_fils,
          currency: "AED",
          command_key: d.key,
          request_hash: hash,
          snapshot: JSON.stringify(snapshot),
        })
        .returning("*");
      if (provider === "mock")
        await trx("hall_mock_transaction").insert({
          id: `hmt_${randomUUID()}`,
          attempt_id: id,
          external_id: external,
          amount_fils: quote.total_fils,
          currency: "AED",
        });
      await trx("hall_guest_cart")
        .where({ id: cart.id })
        .update({
          status: "locked",
          version: cart.version + 1,
          updated_at: new Date(),
        });
      await trx("hall_order_audit").insert({
        id: `hoa_${randomUUID()}`,
        venue_id: cart.venue_id,
        attempt_id: id,
        actor_id: "guest",
        event: cashier ? "cashier.order_requested" : "payment.pending",
        reason: cashier ? "Guest chose payment at the restaurant cashier" : "Guest requested hosted checkout",
      });
      return attempt;
    });
    return new StepResponse(result);
  },
);
export const createCheckoutAttempt = createWorkflow(
  { name: "hall-create-checkout-attempt", store: false },
  function (input: CheckoutInput) {
    return new WorkflowResponse(step(input));
  },
);
