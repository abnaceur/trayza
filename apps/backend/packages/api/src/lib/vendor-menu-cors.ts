import type {
  MedusaRequest,
  MedusaResponse,
  MedusaNextFunction,
} from "@medusajs/framework/http";

/** Only the configured vendor panel origins may call these existing hall APIs
 * from a browser. Server-to-server requests continue through normal auth gates. */
export function vendorMenuCors(
  req: MedusaRequest,
  res: MedusaResponse,
  next: MedusaNextFunction,
) {
  const origin = req.headers.origin;
  if (!origin) return next();
  const allowed = [process.env.VENDOR_CORS, process.env.ADMIN_CORS].filter(Boolean).join(",")
    .split(",")
    .map((s) => s.trim())
    .filter((s) => {
      try {
        return new URL(s).origin === s;
      } catch {
        return false;
      }
    });
  res.vary("Origin");
  if (!allowed.includes(origin)) {
    res.status(403).json({ message: "VENDOR_ORIGIN_REQUIRED" });
    return;
  }
  res.setHeader("Access-Control-Allow-Origin", origin);
  res.setHeader("Access-Control-Allow-Credentials", "true");
  if (req.method === "OPTIONS") {
    res.setHeader("Access-Control-Allow-Methods", "GET, POST, OPTIONS");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "Content-Type, Authorization, X-Seller-Id",
    );
    res.setHeader("Access-Control-Max-Age", "600");
    res.status(204).end();
    return;
  }
  next();
}
