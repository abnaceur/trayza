import { listPagination } from "../../../../lib/list-pagination";
import type {
  AuthenticatedMedusaRequest,
  MedusaResponse,
} from "@medusajs/framework/http";
import { MedusaError } from "@medusajs/framework/utils";
import { requirePermission } from "../../../../lib/staff-access";
import { accessDb } from "../../../../lib/staff-session";
import type { InferTypeOf } from "@medusajs/framework/types";
import VendorOrder from "../../../../modules/hall-ordering/models/vendor-order";
import type { CartQuotedLine } from "../../../../modules/hall-ordering/types";
type FinancialVendorOrder = Omit<InferTypeOf<typeof VendorOrder>, "lines"> & {
  lines: CartQuotedLine[];
};
import { dubaiDay } from "../../../../lib/settlement-report";
export async function GET(
  req: AuthenticatedMedusaRequest,
  res: MedusaResponse,
) {
  const { venue_id, date, vendor_id, cursor } = req.query;
  if (
    typeof venue_id !== "string" ||
    typeof date !== "string" ||
    (vendor_id !== undefined && typeof vendor_id !== "string") ||
    (cursor !== undefined && typeof cursor !== "string")
  )
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "REPORT_SCOPE_REQUIRED",
    );
  await requirePermission(req, "settlement.read", {
    venueId: venue_id,
    vendorId: typeof vendor_id === "string" ? vendor_id : null,
  });
  let range;
  try {
    range = dubaiDay(date);
  } catch {
    throw new MedusaError(
      MedusaError.Types.INVALID_DATA,
      "INVALID_REPORT_DATE",
    );
  }
  const page = listPagination(req.query);
  const db = accessDb(req.scope);
  const result = await db.transaction(async (trx) => {
    await trx.raw("set transaction isolation level repeatable read, read only");
    let query = trx("hall_master_order as o")
      .where({ "o.venue_id": venue_id })
      .where((b) =>
        b
          .where((q) =>
            q
              .where("o.created_at", ">=", range.start)
              .where("o.created_at", "<", range.end),
          )
          .orWhereExists(
            trx("hall_ledger_journal as j")
              .select("j.id")
              .whereRaw("j.master_id=o.id")
              .where("j.created_at", ">=", range.start)
              .where("j.created_at", "<", range.end),
          ),
      );
    if (vendor_id)
      query = query.whereExists(
        trx("hall_vendor_order as v")
          .select("v.id")
          .whereRaw("v.master_id=o.id")
          .where("v.vendor_id", vendor_id),
      );
    if (cursor) query = query.where("o.id", "<", cursor);
    const rows = await query.orderBy("o.id", "desc").limit(page.limit + 1),
      orders = rows.slice(0, page.limit),
      ids = orders.map((o) => o.id),
      v = ids.length
        ? await trx("hall_vendor_order")
            .whereIn("master_id", ids)
            .modify((b) => {
              if (vendor_id) b.where({ vendor_id });
            })
        : [],
      refunds = ids.length
        ? await trx("hall_refund").whereIn("master_id", ids)
        : [],
      attempts =
        !vendor_id && ids.length
          ? await trx("hall_payment_attempt").whereIn(
              "id",
              orders.map((o) => o.attempt_id),
            )
          : [];
    return {
      orders: orders.map((o) => ({
        id: o.id,
        number: o.number,
        table: o.table_label,
        status: o.status,
        paid_at: o.paid_at,
        ...(!vendor_id
          ? {
              amount_fils: o.amount_fils,
              refunded_fils: o.refunded_fils,
              service_fee_fils: o.quote.service_fee_fils,
              service_fee_remaining_fils:
                o.quote.service_fee_fils -
                refunds
                  .filter((r) => r.master_id === o.id && r.status !== "failed")
                  .reduce((n, r) => n + r.allocations.service_fee_fils, 0),
              provider: attempts.find((a) => a.id === o.attempt_id)?.provider,
              external_id: attempts.find((a) => a.id === o.attempt_id)
                ?.external_id,
              refunds: refunds
                .filter((r) => r.master_id === o.id)
                .map((r) => ({
                  id: r.id,
                  status: r.status,
                  amount_fils: r.amount_fils,
                  reason: r.reason,
                })),
            }
          : {}),
        vendors: v
          .filter((v: FinancialVendorOrder) => v.master_id === o.id)
          .map((v: FinancialVendorOrder) => ({
            id: v.id,
            vendor_id: v.vendor_id,
            name: v.vendor_name,
            name_ar: v.vendor_name_ar,
            status: v.status,
            total_fils: v.total_fils,
            refunded_fils: v.refunded_fils,
            lines: v.lines.map((l: any) => ({
              ...l,
              remaining_fils:
                l.total_fils -
                refunds
                  .filter((r) => r.master_id === o.id && r.status !== "failed")
                  .flatMap((r) => r.allocations.lines)
                  .filter((a: any) => a.line_id === l.line_id)
                  .reduce((n, a) => n + a.amount_fils, 0),
            })),
          })),
      })),
      next_cursor: rows.length > page.limit ? orders[orders.length - 1].id : null,
    };
  });
  res.setHeader("Cache-Control", "no-store");
  res.json(result);
}
