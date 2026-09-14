import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import QRCode from "qrcode";
import { requirePermission } from "../../../../lib/staff-access";
import { accessDb } from "../../../../lib/staff-session";
import { venueCommandSchema } from "../../../../lib/venue-schema";
import { manageVenue } from "../../../../workflows/venue-management";
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const venueId = req.query.venue_id;
  if (typeof venueId !== "string" || !/^[\w-]{1,100}$/.test(venueId))
    throw new MedusaError(MedusaError.Types.INVALID_DATA, "VENUE_REQUIRED");
  await requirePermission(req, "tables.manage", { venueId, vendorId: null });
  const db = accessDb(req.scope);
  const [venue, profile, zones, tables, codes] = await Promise.all([
    db("hall_venue").where({ id: venueId }).first(),
    db("hall_venue_profile").where({ venue_id: venueId }).first(),
    db("hall_seating_zone")
      .where({ venue_id: venueId })
      .whereNull("deleted_at")
      .orderBy("name"),
    db("hall_table")
      .where({ venue_id: venueId })
      .whereNull("deleted_at")
      .orderBy("label"),
    db("hall_qr_code")
      .where({ venue_id: venueId })
      .whereNull("revoked_at")
      .whereNull("deleted_at"),
  ]);
  const origin =
    process.env.HALL_WEB_ORIGIN ||
    (process.env.NODE_ENV !== "production" ? "http://localhost:3100" : "");
  if (!origin)
    throw new MedusaError(
      MedusaError.Types.UNEXPECTED_STATE,
      "PUBLIC_ORIGIN_REQUIRED",
    );
  const qr = await Promise.all(
    codes.map(async (c) => ({
      id: c.id,
      table_id: c.table_id,
      expires_at: c.expires_at,
      last_scan_at: c.last_scan_at,
      scan_count: c.scan_count,
      url: `${origin}/q/${c.token}`,
      image: await QRCode.toDataURL(`${origin}/q/${c.token}`, {
        errorCorrectionLevel: "Q",
        margin: 4,
        width: 600,
      }),
    })),
  );
  res.setHeader("Cache-Control", "no-store");
  const logo = profile?.logo_asset_id ? await db("hall_food_asset as a").join("hall_vendor as v", "v.id", "a.vendor_id").where({ "a.id": profile.logo_asset_id, "v.venue_id": venueId }).whereNull("a.deleted_at").select("a.storage_key").first() : null;
  res.json({
    logo_url: logo ? `/api/media/${logo.storage_key}` : null,
    venue,
    profile: profile || {
      version: 1,
      name_ar: "",
      address: "",
      address_ar: "",
      support_email: "",
      tax_registration_number: "",
      ordering_open: true,
      closure_message: "",
      table_delivery: true,
      pickup: true,
      hours: {},
    },
    zones,
    tables,
    qr,
  });
}
export async function POST(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const parsed = venueCommandSchema.safeParse(req.body);
  if (!parsed.success)
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "INVALID_VENUE_COMMAND",
    );
  const { result } = await manageVenue(req.scope).run({
    input: {
      actorType: req.auth_context.actor_type,
      actorId: req.auth_context.actor_id,
      mfaVerified: !!req.auth_context.app_metadata?.hall_mfa,
      data: parsed.data,
    },
  });
  res.json(result);
}
