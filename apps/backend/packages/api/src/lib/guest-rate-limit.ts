import { createHmac } from "node:crypto";
import type {
  MedusaRequest,
  MedusaResponse,
  MedusaNextFunction,
} from "@medusajs/framework/http";
import { ContainerRegistrationKeys } from "@medusajs/framework/utils";
import { accessDb } from "./staff-session";
export function guestRateLimit(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  void (async () => {
    const now = Date.now(),
      window = Math.floor(now / 900000),
      key = String(
        req.scope.resolve(ContainerRegistrationKeys.CONFIG_MODULE).projectConfig
          .http.jwtSecret,
      ),
      db = accessDb(req.scope),
      peer = req.socket.remoteAddress || "unknown";
    const body = req.body as { action?: string; token?: string },
      credential = req.headers["x-hall-guest"];
    const values: Array<[string, number]> = [[`guest:peer:${peer}`, 20000]];
    if (typeof credential === "string")
      values.push([`guest:credential:${credential.slice(0, 100)}`, 2000]);
    else if (
      req.originalUrl.startsWith("/hall/guest/cart") &&
      body?.action === "read"
    )
      values.push([`guest:bootstrap:${peer}`, 1000]);
    for (const [value, limit] of values) {
      const id = createHmac("sha256", key)
        .update(`${window}:${value}`)
        .digest("hex");
      const result = await db.raw(
        "insert into hall_auth_limit(id,attempts,expires_at) values (?,1,?) on conflict(id) do update set attempts=hall_auth_limit.attempts+1 returning attempts",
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
