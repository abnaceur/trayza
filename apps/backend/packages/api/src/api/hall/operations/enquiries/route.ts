import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { requirePermission } from "../../../../lib/staff-access";
import { accessDb } from "../../../../lib/staff-session";
import { listPagination } from "../../../../lib/list-pagination";
type Enquiry = {
  id: string;
  name: string;
  email: string;
  restaurant: string;
  phone: string;
  locations: number;
  plan: string;
  billing: string;
  language: string;
  message: string;
  created_at: string;
};
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse<{
    enquiries: Enquiry[];
    pagination: { total: number; limit: number; offset: number };
  }>,
) {
  await requirePermission(req, "platform.manage", {
    venueId: null,
    vendorId: null,
  });
  const page = listPagination(req.query);
  const query = accessDb(req.scope)("hall_marketing_enquiry").where(
    "created_at",
    ">",
    new Date(Date.now() - 180 * 86400000),
  );
  const total = Number(
    (await query.clone().count({ count: "id" }).first())?.count || 0,
  );
  const enquiries = await query
    .orderBy("created_at", "desc")
    .orderBy("id")
    .limit(page.limit)
    .offset(page.offset)
    .select(
      "id",
      "name",
      "email",
      "restaurant",
      "phone",
      "locations",
      "plan",
      "billing",
      "language",
      "message",
      "created_at",
    );
  res.setHeader("Cache-Control", "no-store");
  res.json({
    enquiries,
    pagination: { total, limit: page.limit, offset: page.offset },
  });
}
