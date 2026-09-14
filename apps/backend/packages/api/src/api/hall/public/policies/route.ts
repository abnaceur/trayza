import type { MedusaRequest, MedusaResponse } from "@medusajs/framework/http";
import { accessDb } from "../../../../lib/staff-session";
import { z } from "zod";
export async function GET(req: MedusaRequest, res: MedusaResponse) {
  const parsed = z.object({ configuration_id: z.string().min(1).max(100).optional() }).strict().safeParse(req.query);
  res.setHeader("Cache-Control", "no-store");
  if (!parsed.success) { res.status(400).json({ message: "INVALID_POLICY_SCOPE" }); return; }
  // No unscoped 'first merchant': a shared hall can have many legal sellers.
  if (!parsed.data.configuration_id) { res.json({ policy: null }); return; }
  const db = accessDb(req.scope),
    config = await db("hall_payment_configuration as c")
      .join("hall_venue as v", "v.id", "c.venue_id")
      .where({ "v.active": true, "c.active": true, "c.id": parsed.data.configuration_id })
      .whereNull("c.deleted_at")
      .select("c.settings", "c.mode", "v.name")
      .first();
  res.setHeader("Cache-Control", "no-store");
  if (!config) {
    res.json({ policy: null });
    return;
  }
  const s = config.settings;
  res.json({
    policy: {
      venue: config.name,
      merchant: s.merchant_legal_name,
      address: s.merchant_address,
      support_email: s.merchant_support_email,
      version: s.terms_version,
      terms_en: s.terms_en,
      terms_ar: s.terms_ar,
      refund_en: s.refund_en,
      refund_ar: s.refund_ar,
      privacy_en: s.privacy_en,
      privacy_ar: s.privacy_ar,
      demo: config.mode !== "live",
    },
  });
}
