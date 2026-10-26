import { boundedBody } from "../../../../lib/bounded-body";
import { NextRequest, NextResponse } from "next/server";
import { cookies } from "next/headers";
const tokenCookie = "hall_staff_token";
const actorCookie = "hall_staff_actor";
const response = (data: unknown, status = 200) =>
  NextResponse.json(data, { status, headers: { "Cache-Control": "no-store" } });
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ operation: string }> },
) {
  const { operation } = await params;
  const allowedOrigins = process.env.HALL_WEB_ORIGIN
    ? [process.env.HALL_WEB_ORIGIN]
    : process.env.NODE_ENV === "production"
      ? []
      : ["http://localhost:3100", "http://127.0.0.1:3100"];
  if (!allowedOrigins.includes(request.headers.get("origin") || ""))
    return response({ code: "ORIGIN_NOT_ALLOWED" }, 403);
  if (!request.headers.get("content-type")?.startsWith("application/json"))
    return response({ code: "JSON_REQUIRED" }, 415);
  let text: string;
  try {
    text = await boundedBody(
      request,
      operation === "menu-image"
        ? 4500000
        : ["menu-save", "payments-save"].includes(operation)
          ? 120000
          : 16384,
    );
  } catch (error) {
    const code = (error as Error).message;
    return response({ code }, code === "REQUEST_TOO_LARGE" ? 413 : 408);
  }
  let body: Record<string, unknown>;
  try {
    body = JSON.parse(text);
    if (!body || typeof body !== "object" || Array.isArray(body))
      throw new Error();
  } catch {
    return response({ code: "INVALID_REQUEST" }, 400);
  }
  const jar = await cookies();
  const token = jar.get(tokenCookie)?.value;
  // Panels and the operations workspace share a host in the supported deployment.
  // Forward only Medusa's session cookie to the fixed backend, never arbitrary
  // browser cookies. Backend session, credential, MFA and scope checks still run.
  const nativeSession = jar.get("connect.sid")?.value;
  const sessionCookie =
    nativeSession &&
    nativeSession.length <= 512 &&
    !/[\r\n;]/.test(nativeSession)
      ? `connect.sid=${encodeURIComponent(nativeSession)}`
      : undefined;
  const actor = jar.get(actorCookie)?.value === "member" ? "member" : "user";
  let path: string;
  let method = "POST";
  let payload: Record<string, unknown> | undefined;
  let loginActor = actor;
  const id =
    typeof body.id === "string" && /^[a-zA-Z0-9_-]{1,100}$/.test(body.id)
      ? body.id
      : null;
  const scopeQuery = new URLSearchParams();
  for (const field of [
    "venue_id",
    "vendor_id",
    "cursor",
    "date",
    "limit",
    "offset",
    "q",
    "status",
    "category_id",
    "mode",
    "account_id",
  ]) {
    if (typeof body[field] === "string" && body[field])
      scopeQuery.set(field, body[field]);
    else if (
      ["limit", "offset"].includes(field) &&
      Number.isSafeInteger(body[field])
    )
      scopeQuery.set(field, String(body[field]));
  }
  const publicOperation = [
    "login",
    "reset-request",
    "link",
    "subscribe-register",
    "subscription-quote",
  ].includes(operation);
  switch (operation) {
    case "subscription-quote":
      path = "/hall/auth/billing-quote";
      payload = body;
      break;
    case "billing-quote":
      path = "/hall/operations/billing-quote";
      payload = body;
      break;
    case "subscribe-register":
      path = "/hall/auth/subscribe-register";
      payload = body;
      break;
    case "billing":
      path = `/hall/operations/billing?${scopeQuery}`;
      method = "GET";
      break;
    case "billing-save":
      path = "/hall/operations/billing";
      payload = body;
      break;
    case "stripe-billing":
      path = `/hall/operations/stripe-billing?${scopeQuery}`;
      method = "GET";
      break;
    case "stripe-billing-save":
      path = "/hall/operations/stripe-billing";
      payload = body;
      break;
    case "enquiries":
      path = `/hall/operations/enquiries?${scopeQuery}`;
      method = "GET";
      break;
    case "cashier":
      path = `/hall/operations/cashier?${scopeQuery}`;
      method = "GET";
      break;
    case "cashier-save":
      path = "/hall/operations/cashier";
      payload = body;
      break;
    case "menu-review":
      path = `/hall/operations/menu-review?${scopeQuery}`;
      method = "GET";
      break;
    case "menu-review-save":
      path = "/hall/operations/menu-review";
      payload = body;
      break;
    case "overview":
      path = `/hall/operations/overview?${scopeQuery}`;
      method = "GET";
      break;
    case "operation-save":
      path = "/hall/operations/overview";
      payload = body;
      break;
    case "vendor-create":
      path = "/hall/operations/vendors";
      payload = body;
      break;
    case "analytics":
    case "settlements":
    case "finance":
      path = `/hall/operations/${operation}?${scopeQuery}`;
      method = "GET";
      break;
    case "settlement-close":
      path = "/hall/operations/settlements";
      payload = body;
      break;
    case "refund-save":
      path = "/hall/operations/refunds";
      payload = body;
      break;
    case "provider-statement":
      path = "/hall/operations/provider-statements";
      payload = body;
      break;
    case "bank-settlements":
      path = `/hall/operations/bank-settlements?${scopeQuery}`;
      method = "GET";
      break;
    case "bank-settlement-save":
      path = "/hall/operations/bank-settlements";
      payload = body;
      break;
    case "payments":
      path = `/hall/operations/payments?${scopeQuery}`;
      method = "GET";
      break;
    case "payments-save":
      path = "/hall/operations/payments";
      payload = body;
      break;
    case "renew":
      path = "/hall/operations/renew";
      payload = {};
      break;
    case "devices":
      path = `/hall/operations/devices?${scopeQuery}`;
      method = "GET";
      break;
    case "heartbeat":
      path = "/hall/operations/devices";
      payload = body;
      break;
    case "runner":
      path = `/hall/operations/runner?${scopeQuery}`;
      method = "GET";
      break;
    case "runner-save":
      path = "/hall/operations/runner";
      payload = body;
      break;
    case "orders":
      path = `/hall/operations/orders?${scopeQuery}`;
      method = "GET";
      break;
    case "order-save":
      path = "/hall/operations/orders";
      payload = body;
      break;
    case "routing":
      path = `/hall/operations/routing?${scopeQuery}`;
      method = "GET";
      break;
    case "routing-retry":
      path = "/hall/operations/routing";
      payload = body;
      break;
    case "menu":
      path = `/hall/operations/menu?${scopeQuery}`;
      method = "GET";
      break;
    case "menu-save":
      path = "/hall/operations/menu";
      payload = body;
      break;
    case "menu-image":
      path = "/hall/operations/menu-image";
      payload = body;
      break;
    case "venue":
      path = `/hall/operations/venue?${scopeQuery}`;
      method = "GET";
      break;
    case "venue-save":
      path = "/hall/operations/venue";
      payload = body;
      break;
    case "logout":
    case "logout-all":
      path = "/hall/staff/logout";
      payload = { all: operation === "logout-all" };
      break;
    case "access":
      path = "/hall/staff/access";
      method = "GET";
      break;
    case "assignments":
    case "invitations":
      path = `/hall/staff/${operation}?${scopeQuery}`;
      method = "GET";
      break;
    case "invite":
      path = "/hall/staff/invitations";
      payload = body;
      break;
    case "cancel-invitation":
      if (!id) return response({ code: "INVALID_REQUEST" }, 400);
      path = `/hall/staff/invitations/${id}/cancel`;
      payload = { reason: body.reason };
      break;
    case "revoke":
      if (!id) return response({ code: "INVALID_REQUEST" }, 400);
      path = `/hall/staff/assignments/${id}/revoke`;
      payload = { reason: body.reason, version: body.version };
      break;
    case "reset-request":
      path = "/hall/auth/reset-request";
      payload = { email: body.email, actor: body.actor };
      break;
    case "link":
      path = "/hall/auth/link";
      payload = body;
      break;
    case "login":
      if (
        !["user", "member"].includes(String(body.actor)) ||
        typeof body.email !== "string" ||
        body.email.length > 254 ||
        typeof body.password !== "string" ||
        body.password.length > 1024
      )
        return response({ code: "INVALID_REQUEST" }, 400);
      loginActor = body.actor as "member" | "user";
      path = `/auth/${loginActor}/emailpass`;
      payload = { email: body.email, password: body.password };
      break;
    case "challenge":
      if (
        !id ||
        typeof body.code !== "string" ||
        body.code.length > 100 ||
        !["totp", "recovery_code"].includes(String(body.method))
      )
        return response({ code: "INVALID_REQUEST" }, 400);
      path = `/auth/mfa/challenges/${id}/verify`;
      payload = { code: body.code, method: body.method };
      break;
    case "me":
      path = "/hall/staff/me";
      method = "GET";
      break;
    case "factors":
      path = "/auth/mfa/factors";
      method = "GET";
      break;
    case "enroll":
      path = "/auth/mfa/factors";
      payload = {
        provider: "totp",
        issuer: "Trayza",
        label: "Staff account",
      };
      break;
    case "cancel-setup":
      if (!id) return response({ code: "INVALID_REQUEST" }, 400);
      path = `/auth/mfa/factors/${id}`;
      method = "DELETE";
      payload = {};
      break;
    case "confirm":
      if (!id || typeof body.code !== "string" || !/^\d{6}$/.test(body.code))
        return response({ code: "INVALID_REQUEST" }, 400);
      path = `/auth/mfa/factors/${id}/verify`;
      payload = { code: body.code };
      break;
    case "recovery":
      path = "/auth/mfa/recovery-codes";
      payload = { count: 8 };
      break;
    default:
      return response({ code: "NOT_FOUND" }, 404);
  }
  if (!publicOperation && !token && !sessionCookie)
    return response({ code: "SIGN_IN_REQUIRED" }, 401);
  const backend =
    process.env.HALL_API_URL ||
    (process.env.NODE_ENV !== "production" ? "http://127.0.0.1:29100" : null);
  if (!backend) return response({ code: "STAFF_API_NOT_CONFIGURED" }, 503);
  try {
    const upstream = await fetch(new URL(path, backend), {
      method,
      cache: "no-store",
      redirect: "error",
      signal: AbortSignal.timeout(
        [
          "billing-save",
          "subscribe-register",
          "subscription-quote",
          "billing-quote",
        ].includes(operation)
          ? 60000
          : 15000,
      ),
      headers: {
        "Content-Type": "application/json",
        ...(!publicOperation && token
          ? { Authorization: `Bearer ${token}` }
          : {}),
        ...(!publicOperation && !token && sessionCookie
          ? { Cookie: sessionCookie }
          : {}),
      },
      ...(payload ? { body: JSON.stringify(payload) } : {}),
    });
    const data = await upstream.json();
    if (!upstream.ok)
      return response(
        {
          code:
            typeof data.message === "string" &&
            /^(BILLING_|SIGNUP_|SUBSCRIPTION_)[A-Z_]+$/.test(data.message)
              ? data.message
              : upstream.status === 401
                ? "SIGN_IN_OR_VERIFICATION_REQUIRED"
                : upstream.status === 400
                  ? "REQUEST_NOT_ACCEPTED"
                  : "STAFF_REQUEST_FAILED",
        },
        upstream.status,
      );
    const { token: issuedToken, ...publicData } = data;
    const result = response(publicData);
    if (["logout", "logout-all", "link"].includes(operation)) {
      result.cookies.delete(tokenCookie);
      result.cookies.delete(actorCookie);
    }
    if (typeof issuedToken === "string") {
      const options = {
        httpOnly: true,
        secure: process.env.NODE_ENV === "production",
        sameSite: "strict" as const,
        path: "/",
        maxAge: 1800,
      };
      result.cookies.set(tokenCookie, issuedToken, options);
      result.cookies.set(actorCookie, loginActor, options);
    }
    return result;
  } catch {
    return response({ code: "STAFF_API_UNAVAILABLE" }, 503);
  }
}
