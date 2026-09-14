import { randomUUID } from "node:crypto";
import {
  createStep,
  StepResponse,
  createWorkflow,
  WorkflowResponse,
} from "@medusajs/framework/workflows-sdk";
import { accessDb } from "../lib/staff-session";
import {
  encryptNotification,
  decryptNotification,
  notificationAdapter,
} from "../lib/notification-provider";
import { toDecimal } from "../modules/hall-ordering/finance";
const queue = createStep(
  "hall-queue-notifications",
  async (_input: { limit?: number }, { container }) => {
    const db = accessDb(container);
    let queued = 0;
    const kinds = [
      "confirmation",
      "ready",
      "rejected",
      "refund_requested",
      "refund_succeeded",
      "refund_failed",
    ] as const;
    for (const channel of ["email", "sms"] as const)
      for (const kind of kinds) {
        let q = db("hall_master_order as m")
          .leftJoin(
            "hall_operational_settings as s",
            "s.venue_id",
            "m.venue_id",
          )
          .whereRaw(
            channel === "email"
              ? "coalesce(s.email_receipts,true)=true and coalesce(m.guest_details->>'email','')<>''"
              : "s.sms_updates=true and coalesce(m.guest_details->>'phone','')<>''",
          );
        let aggregate = "m.id";
        if (["ready", "rejected"].includes(kind)) {
          q = q.join("hall_vendor_order as v", "v.master_id", "m.id");
          aggregate = "v.id";
          q =
            kind === "ready"
              ? q.whereNotNull("v.ready_at")
              : q.whereIn("v.status", ["REJECTED", "CANCELLED"]);
          q = q.select(
            "v.id as vendor_order_id",
            "v.vendor_name",
            "v.vendor_name_ar",
          );
        }
        if (kind.startsWith("refund_")) {
          q = q.join("hall_refund as r", "r.master_id", "m.id");
          aggregate = "r.id";
          if (kind !== "refund_requested")
            q = q.where(
              "r.status",
              kind === "refund_succeeded" ? "succeeded" : "failed",
            );
          q = q.select("r.id as refund_id", "r.amount_fils as refund_amount");
        }
        const rows = await q
          .whereNotExists(
            db("hall_notification as n")
              .select("n.id")
              .whereRaw(`n.event_key=? || ${aggregate} || ?`, [
                `${kind}:`,
                `:${channel}`,
              ]),
          )
          .select("m.*", "s.notification_templates")
          .orderBy("m.paid_at")
          .limit(Math.min(_input.limit || 100, 100));
        for (const row of rows) {
          const ar = row.guest_details.locale === "ar",
            name = ar ? row.vendor_name_ar : row.vendor_name,
            n = row.number,
            subject = ar ? `طلبك #${n}` : `Your order #${n}`;
          let text =
            kind === "confirmation"
              ? ar
                ? `تم تأكيد الطلب #${n}. الإجمالي ${toDecimal(row.amount_fils)} درهم.`
                : `Order #${n} confirmed. Total AED ${toDecimal(row.amount_fils)}.`
              : kind === "ready"
                ? ar
                  ? `طلبك #${n} من ${name} جاهز.`
                  : `Your order #${n} from ${name} is ready.`
                : kind === "rejected"
                  ? ar
                    ? `تعذر تنفيذ طلب ${name} من الطلب #${n}. تواصل مع موظفي القاعة.`
                    : `${name} could not fulfill its part of order #${n}. Please contact venue staff.`
                  : kind === "refund_succeeded"
                    ? ar
                      ? `تم تأكيد استرداد ${toDecimal(row.refund_amount)} درهم للطلب #${n}.`
                      : `A refund of AED ${toDecimal(row.refund_amount)} for order #${n} is confirmed.`
                    : kind === "refund_failed"
                      ? ar
                        ? `تعذر إكمال الاسترداد للطلب #${n}. تواصل مع موظفي القاعة.`
                        : `The refund for order #${n} could not be completed. Please contact venue staff.`
                      : ar
                        ? `تم طلب استرداد ${toDecimal(row.refund_amount)} درهم للطلب #${n}. بانتظار تأكيد المزود.`
                        : `A refund of AED ${toDecimal(row.refund_amount)} was requested for order #${n}. Provider confirmation is pending.`;
          const template =
            row.notification_templates?.[kind]?.[ar ? "ar" : "en"];
          if (template) {
            const variables: Record<string, string> = {
              order_number: String(n),
              vendor_name: name || "",
              total_amount: toDecimal(row.amount_fils),
              refund_amount: toDecimal(row.refund_amount || 0),
            };
            text = template.replace(
              /\{\{([a-z_]+)\}\}/g,
              (_m: string, key: string) => variables[key] || "",
            );
          }
          if (kind === "confirmation" && channel === "email")
            text +=
              "\n\n" +
              row.quote.lines
                .map(
                  (l: any) =>
                    `${l.quantity} × ${ar ? l.name_ar : l.name}: AED ${toDecimal(l.total_fils)}`,
                )
                .join("\n") +
              `\n${ar ? "رسوم الخدمة" : "Service fee"}: AED ${toDecimal(row.quote.service_fee_fils)}\n${ar ? "ضريبة المنتجات" : "Item VAT"}: AED ${toDecimal(row.quote.vat_fils)}`;
          const id = `hn_${randomUUID()}`,
            event_key = `${kind}:${row.refund_id || row.vendor_order_id || row.id}:${channel}`;
          const inserted = await db("hall_notification")
            .insert({
              id,
              venue_id: row.venue_id,
              master_id: row.id,
              event_key,
              channel,
              payload_ciphertext: encryptNotification(id, {
                recipient:
                  channel === "email"
                    ? row.guest_details.email
                    : row.guest_details.phone,
                subject,
                text,
              }),
              available_at: new Date(),
            })
            .onConflict("event_key")
            .ignore()
            .returning("id");
          queued += inserted.length;
        }
      }
    const offline = await db("hall_vendor as v")
      .join("hall_operational_settings as s", "s.venue_id", "v.venue_id")
      .join("hall_vendor_menu as m", "m.vendor_id", "v.id")
      .where("v.active", true)
      .whereNot("s.alert_email", "")
      .whereExists(
        db("hall_vendor_order as o")
          .select("o.id")
          .whereRaw("o.vendor_id=v.id")
          .where({ status: "NEW" })
          .whereRaw(
            "o.created_at < now()-s.offline_seconds*interval '1 second'",
          ),
      )
      .whereNotExists(
        db("hall_kitchen_device as d")
          .select("d.id")
          .whereRaw("d.vendor_id=v.id")
          .whereNull("d.revoked_at")
          .whereRaw(
            "d.last_seen_at > now()-s.offline_seconds*interval '1 second'",
          ),
      )
      .select("v.id", "v.venue_id", "s.alert_email", "m.name")
      .limit(100);
    for (const v of offline) {
      const id = `hn_${randomUUID()}`,
        bucket = Math.floor(Date.now() / 1800000),
        event_key = `kitchen_offline:${v.id}:${bucket}:email`;
      const rows = await db("hall_notification")
        .insert({
          id,
          venue_id: v.venue_id,
          event_key,
          channel: "email",
          payload_ciphertext: encryptNotification(id, {
            recipient: v.alert_email,
            subject:
              "Kitchen connection needs attention / يرجى التحقق من اتصال المطبخ",
            text: `${v.name}: paid orders are awaiting acknowledgement and no tablet has a current heartbeat. Open the venue service desk. / توجد طلبات مدفوعة تنتظر القبول دون اتصال حديث للجهاز. افتح مكتب خدمة القاعة.`,
          }),
          available_at: new Date(),
        })
        .onConflict("event_key")
        .ignore()
        .returning("id");
      queued += rows.length;
    }
    return new StepResponse({ queued });
  },
);
export const queueNotifications = createWorkflow(
  { name: "hall-queue-notifications", store: false },
  function (input: { limit?: number }) {
    return new WorkflowResponse(queue(input));
  },
);
const deliver = createStep(
  "hall-deliver-notifications",
  async (input: { limit?: number }, { container }) => {
    const db = accessDb(container);
    let sent = 0,
      failed = 0;
    for (let i = 0; i < Math.min(input.limit || 20, 100); i++) {
      const found = await db.transaction(async (trx) => {
        const row = await trx("hall_notification")
          .where({ status: "pending" })
          .where("available_at", "<=", new Date())
          .orderBy("available_at")
          .forUpdate()
          .skipLocked()
          .first();
        if (!row) return false;
        try {
          await notificationAdapter(row.channel).send(
            row.id,
            decryptNotification(row.id, row.payload_ciphertext),
          );
          await trx("hall_notification")
            .where({ id: row.id })
            .update({
              status: "sent",
              sent_at: new Date(),
              updated_at: new Date(),
            });
          sent++;
        } catch {
          await trx("hall_notification")
            .where({ id: row.id })
            .update({
              attempts: row.attempts + 1,
              status: row.attempts >= 7 ? "failed" : "pending",
              available_at: new Date(
                Date.now() + Math.min(3600000, 30000 * 2 ** row.attempts),
              ),
              error_code: "NOTIFICATION_PROVIDER_UNAVAILABLE",
              updated_at: new Date(),
            });
          failed++;
        }
        return true;
      });
      if (!found) break;
    }
    return new StepResponse({ sent, failed });
  },
);
export const deliverNotifications = createWorkflow(
  { name: "hall-deliver-notifications", store: false },
  function (input: { limit?: number }) {
    return new WorkflowResponse(deliver(input));
  },
);
