import { createHmac } from "node:crypto";
import type {
  MedusaRequest,
  MedusaResponse,
  MedusaNextFunction,
} from "@medusajs/framework/http";
import { accessDb } from "./staff-session";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
export function staffRateLimit(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  void (async () => {
    const db = accessDb(req.scope),
      now = Date.now(),
      window = Math.floor(now / 900000);
    const path = req.originalUrl.split("?")[0];
    const reset = path.endsWith("reset-request");
    const signup = path.endsWith("subscribe-register");
    const quote = path.endsWith("billing-quote");
    const body = req.body as { email?: unknown; token?: unknown };
    const email =
      typeof body?.email === "string"
        ? body.email.toLowerCase().slice(0, 254)
        : "";
    const key = String(
      req.scope.resolve(ContainerRegistrationKeys.CONFIG_MODULE).projectConfig
        .http.jwtSecret,
    );
    const values: Array<[string, number]> = [
      [
        `ip:${req.socket.remoteAddress || "unknown"}:${reset ? "reset" : signup ? "signup" : quote ? "billing-quote" : "auth"}`,
        reset ? 60 : signup ? 40 : 300,
      ],
    ];
    if (email)
      values.push([
        `email:${email}:${reset ? "reset" : signup ? "signup" : "auth"}`,
        reset ? 3 : signup ? 8 : 20,
      ]);
    for (const [value, limit] of values) {
      const id = createHmac("sha256", key)
        .update(`${window}:${value}`)
        .digest("hex");
      const result = await db.raw(
        "insert into hall_auth_limit (id, attempts, expires_at) values (?, 1, ?) on conflict (id) do update set attempts = hall_auth_limit.attempts + 1 returning attempts",
        [id, new Date((window + 1) * 900000)],
      );
      if (result.rows[0].attempts > limit) {
        res.setHeader(
          "Retry-After",
          Math.ceil(((window + 1) * 900000 - now) / 1000),
        );
        res.status(429).json({ message: "TRY_AGAIN_LATER" });
        return;
      }
    }
    next();
  })().catch(next);
}
/** The staff lifecycle uses expiring single-use links. Disable alternate native
 * reset/update/register endpoints so they cannot circumvent this lifecycle. */
export function blockNativeStaffLifecycle(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  if (
    /^\/auth\/(user|member)\/emailpass\/(reset-password|update|register)(?:\/|\?|$)/.test(
      decodeURIComponent(req.originalUrl),
    )
  ) {
    res.status(403).json({ message: "USE_STAFF_ACCOUNT_FLOW" });
    return;
  }
  next();
}
