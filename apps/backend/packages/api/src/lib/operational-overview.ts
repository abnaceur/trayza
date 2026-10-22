import { searchPattern } from "./list-pagination";
import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "./staff-session";
import { dubaiDay } from "./settlement-report";
import { orderDestinations } from "./order-destinations";
export async function operationalOverview(
  container: MedusaContainer,
  venue: string,
  date: string,
  cursor?: string,
  page = { limit: 24, offset: 0, q: "", status: "", vendor: "" },
) {
  const db = accessDb(container),
    { start, end } = dubaiDay(date);
  return db.transaction(async (trx) => {
    await trx.raw("set transaction isolation level repeatable read, read only");
    const settings = (await trx("hall_operational_settings")
      .where({ venue_id: venue })
      .first()) || {
      version: 0,
      email_receipts: true,
      sms_updates: false,
      browser_updates: true,
      acknowledgement_seconds: 60,
      late_seconds: 300,
      offline_seconds: 45,
    };
    const vendors = await trx("hall_vendor as v")
      .leftJoin("hall_vendor_menu as m", "m.vendor_id", "v.id")
      .leftJoin("hall_vendor_contract as c", "c.vendor_id", "v.id")
      .where("v.venue_id", venue)
      .whereNull("v.deleted_at")
      .select(
        "v.id",
        "v.active",
        "m.name",
        "m.name_ar",
        "m.closed",
        "m.prep_minutes",
        "c.contact_email",
        "c.contract_reference",
        "c.position",
        "c.version",
      )
      .orderBy("c.position");
    const tables = await trx("hall_table")
      .where({ venue_id: venue, active: true })
      .whereNull("deleted_at")
      .select("id", "label", "label_ar");
    const query = trx("hall_master_order")
      .where({ venue_id: venue })
      .where((b) =>
        b
          .whereExists(
            trx("hall_vendor_order as open")
              .select("open.id")
              .whereRaw("open.master_id=hall_master_order.id")
              .whereNotIn("open.status", [
                "DELIVERED",
                "COLLECTED",
                "REJECTED",
                "CANCELLED",
              ]),
          )
          .orWhere((q) =>
            q.where("created_at", ">=", start).where("created_at", "<", end),
          ),
      );
    if (page.vendor) query.whereExists(trx("hall_vendor_order as filter_vendor").select("filter_vendor.id").whereRaw("filter_vendor.master_id=hall_master_order.id").where("filter_vendor.vendor_id", page.vendor));
    if (page.status) query.where(b => b.where("status", page.status).orWhereExists(trx("hall_vendor_order as filter_status").select("filter_status.id").whereRaw("filter_status.master_id=hall_master_order.id").where("filter_status.status", page.status)));
    if (page.q) query.where(b => b.whereILike("number", searchPattern(page.q)).orWhereILike("table_label", searchPattern(page.q)).orWhereILike("table_label_ar", searchPattern(page.q)).orWhereExists(trx("hall_vendor_order as search_vendor").select("search_vendor.id").whereRaw("search_vendor.master_id=hall_master_order.id").where(c => c.whereILike("search_vendor.vendor_name", searchPattern(page.q)).orWhereILike("search_vendor.vendor_name_ar", searchPattern(page.q)))));
    const total = Number((await query.clone().count({ count: "id" }).first())?.count || 0);
    if (cursor) query.where("id", "<", cursor);
    const rows = await query.orderBy("id", "desc").limit(page.limit + 1).offset(page.offset),
      masters = rows.slice(0, page.limit),
      ids = masters.map((o) => o.id),
      parts = ids.length
        ? await trx("hall_vendor_order").whereIn("master_id", ids)
        : [],
      destinations = await orderDestinations(trx, ids);
    const orders = masters.map((o) => ({
      id: o.id,
      number: o.number,
      version: o.version,
      status: o.status,
      fulfillment: o.fulfillment,
      table_id: destinations.get(o.id)?.table_id || o.table_id,
      table_label: destinations.get(o.id)?.table_label || o.table_label,
      table_label_ar:
        destinations.get(o.id)?.table_label_ar || o.table_label_ar,
      original_table: o.table_label,
      paid_at: o.paid_at,
      vendors: parts
        .filter((v) => v.master_id === o.id)
        .map((v) => ({
          id: v.id,
          vendor_id: v.vendor_id,
          name: v.vendor_name,
          name_ar: v.vendor_name_ar,
          status: v.status,
          version: v.version,
          prep_minutes: v.prep_minutes,
          lines: v.lines,
        })),
    }));
    const day = () =>
      trx("hall_master_order")
        .where({ venue_id: venue })
        .where("created_at", ">=", start)
        .where("created_at", "<", end);
    const counts = await day()
      .select(
        trx.raw(
          `count(*)::int as orders, coalesce(sum(amount_fils) filter(where payment_status='paid'),0)::bigint as captured_fils, percentile_cont(0.5) within group(order by extract(epoch from (created_at-scanned_at))) as scan_seconds, count(*) filter(where (select count(*) from hall_vendor_order v where v.master_id=hall_master_order.id)>1)::int as multi_vendor_orders`,
        ),
      )
      .first();
    const timing = await trx("hall_vendor_order as v")
      .join("hall_master_order as o", "o.id", "v.master_id")
      .where("v.venue_id", venue)
      .where("o.created_at", ">=", start)
      .where("o.created_at", "<", end)
      .select(
        trx.raw(
          `count(*)::int as vendor_orders, count(*) filter(where exists(select 1 from hall_kitchen_ticket k where k.vendor_order_id=v.id and k.vendor_id=v.vendor_id and k.venue_id=v.venue_id))::int as routed_orders, percentile_cont(0.5) within group(order by extract(epoch from (v.accepted_at-o.created_at))) as acknowledgement_seconds, percentile_cont(0.5) within group(order by extract(epoch from (v.ready_at-coalesce(v.preparing_at,v.accepted_at)))) as preparation_seconds, percentile_cont(0.5) within group(order by extract(epoch from (v.fulfilled_at-v.ready_at))) as delivery_seconds`,
        ),
      )
      .first();
    const corrections = await day()
      .whereExists(
        trx("hall_order_audit as a")
          .select("a.id")
          .whereRaw("a.master_id=hall_master_order.id")
          .where((q) =>
            q
              .where("a.event", "order.table_corrected")
              .orWhereRaw("a.metadata->>'manual_intervention'='true'"),
          ),
      )
      .countDistinct("id as n")
      .first();
    const attempts = await trx("hall_payment_attempt")
      .where({ venue_id: venue })
      .where("created_at", ">=", start)
      .where("created_at", "<", end)
      .groupBy("status")
      .select("status")
      .count("* as count");
    const failures = await trx("hall_payment_attempt as p")
      .where({ "p.venue_id": venue })
      .where("p.created_at", ">=", start)
      .where("p.created_at", "<", end)
      .where({ status: "failed" })
      .whereExists(
        trx("hall_order_audit as a")
          .select("a.id")
          .whereRaw("a.attempt_id=p.id")
          .whereRaw("a.metadata->>'failure_kind'='issuer_decline'"),
      )
      .count("* as n")
      .first();
    const paidCount = Number(
        attempts.find((a) => a.status === "captured")?.count || 0,
      ),
      failedCount = Number(
        attempts.find((a) => a.status === "failed")?.count || 0,
      ),
      issuerDeclines = Number(failures?.n || 0),
      denominator = paidCount + failedCount - issuerDeclines;
    const audit = await trx
      .unionAll(
        [
          trx("hall_order_audit")
            .where({ venue_id: venue })
            .select("id", "created_at", "actor_id", "event", "reason"),
          trx("hall_payment_audit")
            .where({ venue_id: venue })
            .select(
              "id",
              "created_at",
              "actor_key as actor_id",
              "event",
              "reason",
            ),
          trx("hall_operation_audit")
            .where({ venue_id: venue })
            .select(
              "id",
              "created_at",
              "actor_id",
              "action as event",
              "reason",
            ),
        ],
        true,
      )
      .orderBy("created_at", "desc")
      .limit(100);
    const requests = await trx("hall_refund_request")
        .where({ venue_id: venue, status: "open" })
        .orderBy("created_at")
        .limit(100),
      issues = await trx("hall_fulfillment_issue")
        .where({ venue_id: venue })
        .whereNull("resolved_at")
        .orderBy("created_at")
        .limit(100);
    const notifications = await trx("hall_notification")
        .where({ venue_id: venue })
        .whereNot({ status: "sent" })
        .select(
          "id",
          "channel",
          "status",
          "attempts",
          "error_code",
          "created_at",
        )
        .orderBy("created_at")
        .limit(100),
      webhooks = await trx("hall_payment_webhook")
        .where({ venue_id: venue, status: "failed" })
        .select("id", "status", "attempts", "error_code", "created_at")
        .limit(100);
    const devices = await trx("hall_kitchen_device")
      .where({ venue_id: venue })
      .whereNull("revoked_at")
      .whereNull("deleted_at")
      .select("vendor_id", "label", "last_seen_at");
    const payments = await trx("hall_payment_configuration")
      .where({ venue_id: venue, active: true, mode: "live" })
      .whereNotNull("vendor_id")
      .whereNull("deleted_at")
      .select("provider", "vendor_id");
    const vendorsWithoutPayment = vendors.filter((v) => v.active &&
      !payments.some((p) => p.vendor_id === v.id && p.provider === "tap"));
    const profile=await trx('hall_venue_profile').where({venue_id:venue}).first();
    const unapprovedMenus = await trx("hall_vendor as v")
      .where({ "v.venue_id": venue, "v.active": true }).whereNull("v.deleted_at")
      .whereNotExists(trx("hall_menu_review as r").select("r.id").whereRaw("r.vendor_id=v.id").where("r.status", "approved").whereNull("r.deleted_at"))
      .select("v.id");
    const pendingImports = await trx("hall_menu_import").where({ venue_id: venue, status: "pending" }).whereNull("deleted_at").count("* as n").first();
    const catalogGaps=await trx('hall_vendor as v').where({'v.venue_id':venue,'v.active':true}).whereNotExists(trx('hall_food_item as i').select('i.id').whereRaw('i.vendor_id=v.id').where({'i.active':true,'i.available':true}).whereNull('i.deleted_at')).select('v.id');
    const qrGaps=await trx('hall_table as t').where({'t.venue_id':venue,'t.active':true}).whereNull('t.deleted_at').whereNotExists(trx('hall_qr_code as q').select('q.id').whereRaw('q.table_id=t.id').whereNull('q.revoked_at').whereNull('q.deleted_at').where(b=>b.whereNull('q.expires_at').orWhere('q.expires_at','>',new Date()))).count('* as n').first();
    const unresolvedPayments=await trx('hall_payment_attempt').where({venue_id:venue}).whereNot('provider','cashier').whereIn('status',['review','created','pending']).where('created_at','<',new Date(Date.now()-900000)).count('* as n').first();
    const unposted=await trx('hall_master_order as m').where({'m.venue_id':venue}).whereNotExists(trx('hall_ledger_journal as j').select('j.id').whereRaw('j.master_id=m.id').where({kind:'capture'})).count('* as n').first();
    const routingFailed=await trx('hall_outbox').where({venue_id:venue,status:'failed'}).count('* as n').first();
    return {
      venue_active: (await trx("hall_venue").where({ id: venue }).first())
        ?.active,
      date,
      orders,
      pagination: { total, limit: page.limit, offset: page.offset },
      next_cursor: rows.length > page.limit ? masters[masters.length - 1].id : null,
      vendors,
      tables,
      settings: {
        version: settings.version,
        alert_email: settings.alert_email || "",
        notification_templates: settings.notification_templates || {},
        email_receipts: settings.email_receipts,
        sms_updates: settings.sms_updates,
        browser_updates: settings.browser_updates,
        acknowledgement_seconds: settings.acknowledgement_seconds,
        late_seconds: settings.late_seconds,
        offline_seconds: settings.offline_seconds,
      },
      metrics: {
        ...counts,
        ...timing,
        manual_corrections: Number(corrections?.n || 0),
        payment_attempts: attempts,
        issuer_declines: issuerDeclines,
        payment_technical_denominator: denominator,
        payment_technical_success_percent: denominator
          ? (paidCount / denominator) * 100
          : null,
      },
      audit,
      requests,
      issues,
      notifications,
      webhooks,
      health: {
        vendors_without_menu_approval: unapprovedMenus.map((vendor: { id: string }) => vendor.id),
        pending_import_references: Number(pendingImports?.n || 0),
        live_payment_configured: vendors.some((v) => v.active) && !vendorsWithoutPayment.length,
        vendors_without_live_payment: vendorsWithoutPayment.map((v) => v.id),
        venue_identity_complete:!!(profile?.name_ar&&profile?.address&&profile?.address_ar&&profile?.support_email&&!profile.support_email.endsWith('.example')),
        vendors_without_available_products:catalogGaps.map(v=>v.id),
        tables_without_active_qr:Number(qrGaps?.n||0),
        unresolved_payments:Number(unresolvedPayments?.n||0),
        unposted_paid_orders:Number(unposted?.n||0),
        failed_kitchen_routes:Number(routingFailed?.n||0),
        active_vendors: vendors.filter((v) => v.active).length,
        active_tables: tables.length,
        payment: payments.length && !vendorsWithoutPayment.length
          ? { provider: [...new Set(payments.map((p) => p.provider))].join(" / "), mode: "live" }
          : null,
        offline_vendors: vendors
          .filter(
            (v) =>
              v.active &&
              !devices.some(
                (d) =>
                  d.vendor_id === v.id &&
                  Date.now() - new Date(d.last_seen_at).getTime() <
                    settings.offline_seconds * 1000,
              ),
          )
          .map((v) => v.id),
        email_configured:
          !!process.env.HALL_SMTP_HOST || process.env.NODE_ENV !== "production",
        sms_configured: !!(
          process.env.HALL_SMS_ACCOUNT_SID &&
          process.env.HALL_SMS_AUTH_TOKEN &&
          process.env.HALL_SMS_FROM
        ),
      },
      server_time: new Date().toISOString(),
    };
  });
}
