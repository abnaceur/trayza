import { randomUUID, randomBytes, createHash } from "node:crypto";
import { isDeepStrictEqual } from "node:util";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { MedusaError } from "@medusajs/framework/utils";
import { accessDb } from "../lib/staff-session";
import { qrContext } from "../lib/qr-context";
import { cartCommandSchema, type CartCommand } from "../lib/cart-schema";
import { quoteCart } from "../lib/cart-quote";
const invalid = (code: string) =>
  new MedusaError(MedusaError.Types.INVALID_DATA, code);
const unauth = () =>
  new MedusaError(MedusaError.Types.UNAUTHORIZED, "GUEST_SESSION_REQUIRED");
const conflict = (code = "CART_CHANGED_REFRESH") =>
  new MedusaError(MedusaError.Types.CONFLICT, code);
type Input = { credential: string | null; data: CartCommand };
const command = createStep(
  "hall-guest-cart-command",
  async (input: Input, { container }) => {
    const parsed = cartCommandSchema.safeParse(input.data);
    if (!parsed.success) throw invalid("INVALID_CART_COMMAND");
    const d = parsed.data,
      db = accessDb(container);
    let issuedToken: string | null = null;
    const result = await db.transaction(async (trx) => {
      let context = await qrContext(trx, d.token);
      await trx.raw(
        "select pg_advisory_xact_lock_shared(hashtextextended(?,0))",
        [`hall-venue:${context.venue.id}`],
      );
      context = await qrContext(trx, d.token);
      let session: any;
      if (input.credential && /^[A-Za-z0-9_-]{43}$/.test(input.credential))
        session = await trx("hall_guest_session")
          .where({
            token_hash: createHash("sha256")
              .update(input.credential)
              .digest("hex"),
          })
          .where("expires_at", ">", new Date())
          .whereNull("deleted_at")
          .first();
      if (!session) {
        if (d.action !== "read") throw unauth();
        issuedToken = randomBytes(32).toString("base64url");
        [session] = await trx("hall_guest_session")
          .insert({
            id: `hgs_${randomUUID()}`,
            token_hash: createHash("sha256").update(issuedToken).digest("hex"),
            expires_at: new Date(Date.now() + 86400000),
            last_seen_at: new Date(),
          })
          .returning("*");
      }
      await trx.raw("select pg_advisory_xact_lock(hashtextextended(?,0))", [
        `hall-cart:${session.id}:${context.table.id}`,
      ]);
      let cart = await trx("hall_guest_cart")
        .where({ session_id: session.id, table_id: context.table.id })
        .whereIn("status", ["open", "locked"])
        .whereNull("deleted_at")
        .first();
      if (
        cart &&
        new Date(cart.expires_at).getTime() <= Date.now() &&
        cart.status === "open"
      ) {
        await trx("hall_guest_cart")
          .where({ id: cart.id })
          .update({ status: "expired", updated_at: new Date() });
        cart = null;
      }
      if (!cart) {
        if (d.action !== "read") throw unauth();
        [cart] = await trx("hall_guest_cart")
          .insert({
            id: `hgc_${randomUUID()}`,
            session_id: session.id,
            venue_id: context.venue.id,
            table_id: context.table.id,
            qr_id: context.qr.id,
            expires_at: new Date(Date.now() + 86400000),
            scanned_at: new Date(),
          })
          .returning("*");
        await trx("hall_qr_code")
          .where({ id: context.qr.id })
          .update({
            last_scan_at: new Date(),
            scan_count: trx.raw("scan_count + 1"),
          });
      }
      if (d.action !== "read") {
        if (d.cart_id !== cart.id) throw unauth();
        const hash = createHash("sha256")
            .update(JSON.stringify(d))
            .digest("hex"),
          old = await trx("hall_cart_command")
            .where({ cart_id: cart.id, command_key: d.key })
            .first();
        if (old) {
          if (old.request_hash !== hash)
            throw conflict("IDEMPOTENCY_PAYLOAD_CHANGED");
        } else {
          if (cart.status !== "open") throw conflict("PAYMENT_IN_PROGRESS");
          if (cart.version !== d.version) throw conflict();
          let values: any = {
            version: cart.version + 1,
            qr_id: context.qr.id,
            updated_at: new Date(),
            terms_accepted_at: null,
            terms_version: null,
          };
          if (d.action === "replace") {
            const candidate = {
              ...cart,
              items: d.items,
              fulfillment: d.fulfillment,
            };
            const quote = await quoteCart(container, candidate, d.token, trx);
            if (quote.issues.includes("SINGLE_RESTAURANT_REQUIRED"))
              throw invalid("SINGLE_RESTAURANT_REQUIRED");
            // Existing unavailable lines can be removed. Every retained/added line must validate.
            const changed = d.items.filter(
              (line) =>
                !cart.items.some(
                  (old: any) =>
                    old.line_id === line.line_id &&
                    isDeepStrictEqual(old, line),
                ),
            );
            const invalidLine = quote.lines.find(
              (line) =>
                changed.some((c) => c.line_id === line.line_id) &&
                line.issues.length,
            );
            if (invalidLine) throw conflict(invalidLine.issues[0]);
            if (
              d.items.length &&
              quote.issues.includes("FULFILLMENT_UNAVAILABLE") &&
              (changed.length || d.fulfillment !== cart.fulfillment)
            )
              throw conflict("FULFILLMENT_UNAVAILABLE");
            if (
              quote.issues.includes("TOO_MANY_VENDORS") ||
              quote.issues.includes("ORDER_LIMIT_EXCEEDED")
            )
              throw invalid("ORDER_LIMIT_EXCEEDED");
            values = {
              ...values,
              items: JSON.stringify(d.items),
              fulfillment: d.fulfillment,
              quote: JSON.stringify(quote),
            };
          } else {
            const quote = await quoteCart(container, cart, d.token, trx);
            if (!cart.items.length || !quote.valid)
              throw conflict("CART_NOT_ORDERABLE");
            if (quote.quote_hash !== d.quote_hash)
              throw conflict("PRICE_CHANGED_REVIEW");
            values = {
              ...values,
              guest_name: d.contact.name,
              phone: d.contact.phone,
              receipt_email: d.contact.email,
              locale: d.locale,
              terms_accepted_at: new Date(),
              terms_version: quote.policy?.version || "pilot-draft-v1",
              quote: JSON.stringify(quote),
            };
          }
          [cart] = await trx("hall_guest_cart")
            .where({ id: cart.id })
            .update(values)
            .returning("*");
          await trx("hall_cart_command").insert({
            id: `hcc_${randomUUID()}`,
            cart_id: cart.id,
            command_key: d.key,
            request_hash: hash,
            result: JSON.stringify({ version: cart.version, action: d.action }),
          });
        }
      }
      await trx("hall_guest_session")
        .where({ id: session.id })
        .update({ last_seen_at: new Date() });
      const quote =
        cart.status === "locked"
          ? cart.quote
          : await quoteCart(container, cart, d.token, trx);
      return {
        cart: {
          id: cart.id,
          version: cart.version,
          status: cart.status,
          items: cart.items,
          fulfillment: cart.fulfillment,
          quote,
          contact: {
            name: cart.guest_name,
            phone: cart.phone,
            email: cart.receipt_email,
          },
          locale: cart.locale,
          prepared:
            !!cart.terms_accepted_at &&
            cart.quote?.quote_hash === quote.quote_hash,
          expires_at: cart.expires_at,
        },
        venue: {
          name: context.venue.name,
          name_ar: context.profile?.name_ar || context.venue.name,
        },
        table: { label: context.table.label, label_ar: context.table.label_ar },
        issued_token: issuedToken,
      };
    });
    return new StepResponse(result);
  },
);
export const guestCart = createWorkflow(
  { name: "hall-guest-cart", store: false },
  function (input: Input) {
    return new WorkflowResponse(command(input));
  },
);
