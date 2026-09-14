import { boundedBody } from "./bounded-body";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
const safeCodes = new Set([
  "PAYMENT_PROVIDER_NOT_CONFIGURED",
  "TRACKING_UNAVAILABLE",
  "QR_UNAVAILABLE",
  "INVALID_CART_COMMAND",
  "CART_CHANGED_REFRESH",
  "GUEST_SESSION_REQUIRED",
  "IDEMPOTENCY_PAYLOAD_CHANGED",
  "PAYMENT_IN_PROGRESS",
  "VENUE_CLOSED",
  "ITEM_UNAVAILABLE",
  "VENDOR_UNAVAILABLE",
  "MODIFIER_SELECTION_REQUIRED",
  "UNKNOWN_MODIFIER_GROUP",
  "MODIFIER_UNAVAILABLE",
  "FULFILLMENT_UNAVAILABLE",
  "TOO_MANY_VENDORS",
  "SINGLE_RESTAURANT_REQUIRED",
  "ORDER_LIMIT_EXCEEDED",
  "CART_NOT_ORDERABLE",
  "PRICE_CHANGED_REVIEW",
  "TRY_AGAIN_LATER",
]);
export async function guestProxy(
  req: NextRequest,
  operation:
    | "menu"
    | "cart"
    | "track"
    | "order-access"
    | "checkout"
    | "payment"
    | "reorder",
) {
  const response = (data: unknown, status = 200) =>
    NextResponse.json(data, {
      status,
      headers: { "Cache-Control": "no-store" },
    });
  const origin =
      process.env.HALL_WEB_ORIGIN ||
      (process.env.NODE_ENV !== "production" ? "http://localhost:3100" : ""),
    origins = [
      origin,
      ...(process.env.NODE_ENV !== "production"
        ? ["http://127.0.0.1:3100"]
        : []),
    ];
  if (!origin || !origins.includes(req.headers.get("origin") || ""))
    return response({ code: "ORIGIN_NOT_ALLOWED" }, 403);
  if (!req.headers.get("content-type")?.startsWith("application/json"))
    return response({ code: "JSON_REQUIRED" }, 415);
  let text: string;
  try {
    text = await boundedBody(req, 1000000);
  } catch (error) {
    const code = (error as Error).message;
    return response({ code }, code === "REQUEST_TOO_LARGE" ? 413 : 408);
  }
  let body: any;
  try {
    body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Error();
  } catch {
    return response({ code: "INVALID_CART_COMMAND" }, 400);
  }
  const cookieName =
      process.env.NODE_ENV === "production"
        ? "__Host-hall_guest"
        : "hall_guest",
    credential = (await cookies()).get(cookieName)?.value;
  const backend =
    process.env.HALL_API_URL ||
    (process.env.NODE_ENV !== "production" ? "http://127.0.0.1:29100" : "");
  if (!backend) return response({ code: "TEMPORARILY_UNAVAILABLE" }, 503);
  try {
    const upstream = await fetch(`${backend}/hall/guest/${operation}`, {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
        ...(credential ? { "x-hall-guest": credential } : {}),
      },
      body: JSON.stringify(body),
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(15000),
    });
    const data = await upstream.json();
    if (!upstream.ok)
      return response(
        {
          code: safeCodes.has(data.message)
            ? data.message
            : "TEMPORARILY_UNAVAILABLE",
        },
        upstream.status,
      );
    const { issued_token, ...visible } = data;
    const result = response(visible);
    if (typeof issued_token === "string")
      result.cookies.set(cookieName, issued_token, {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "lax",
        path: "/",
        maxAge: 86400,
      });
    return result;
  } catch {
    return response({ code: "TEMPORARILY_UNAVAILABLE" }, 503);
  }
}
