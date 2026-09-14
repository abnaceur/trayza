import { randomUUID } from "node:crypto";
import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "./staff-session";
/** Deliberately disabled until the venue records its retention decision. Financial
 * amounts, identities, tax facts, payment references and journals are preserved. */
export async function privacyRetention(
  container: MedusaContainer,
  input: { days: number; execute: boolean; actor: string; reason: string },
) {
  if (
    !Number.isInteger(input.days) ||
    input.days < 30 ||
    input.days > 3650 ||
    input.actor.length < 3 ||
    input.reason.length < 3
  )
    throw new Error("Invalid retention policy");
  const db = accessDb(container);
  return db.transaction(async (trx) => {
    await trx.raw(
      "select pg_advisory_xact_lock(hashtext('hall:privacy-retention'))",
    );
    const carts = await trx("hall_guest_cart as c")
      .whereRaw("hall_privacy_eligible(c.id,?)", [input.days])
      .whereNotExists(
        trx("hall_privacy_action as p")
          .select("cart_id")
          .whereRaw("p.cart_id=c.id"),
      )
      .select("c.id", "c.venue_id")
      .orderBy("c.expires_at")
      .limit(100)
      .forUpdate("c");
    if (!input.execute)
      return { eligible: carts.length, processed: 0, batch_limit: 100 };
    let processed = 0;
    for (const cart of carts) {
      const attempts = await trx("hall_payment_attempt")
        .where({ cart_id: cart.id })
        .forUpdate();
      const masters = await trx("hall_master_order")
        .where({ cart_id: cart.id })
        .forUpdate();
      // Recheck after locking financial rows: pending/refund races must retain data.
      if (
        !(
          await trx.raw("select hall_privacy_eligible(?,?) as allowed", [
            cart.id,
            input.days,
          ])
        ).rows[0].allowed
      )
        continue;
      for (const a of attempts)
        await trx.raw(
          `update hall_payment_attempt set snapshot=jsonb_set(jsonb_set(snapshot,'{guest}',jsonb_build_object('name','','phone','','email','','locale',snapshot#>>'{guest,locale}')),'{quote}',hall_without_notes(snapshot->'quote')),version=version+1,updated_at=now() where id=?`,
          [a.id],
        );
      for (const m of masters) {
        await trx.raw(
          `update hall_master_order set guest_details=jsonb_build_object('name','','phone','','email','','locale',guest_details->>'locale'),quote=hall_without_notes(quote),version=version+1,updated_at=now() where id=?`,
          [m.id],
        );
        await trx.raw(
          `update hall_vendor_order set lines=hall_without_notes(lines),version=version+1,updated_at=now() where master_id=?`,
          [m.id],
        );
        await trx("hall_notification")
          .where({ master_id: m.id })
          .update({
            payload_ciphertext: "REDACTED_AFTER_RETENTION",
            status: trx.raw(
              "case when status='sent' then 'sent' else 'expired' end",
            ),
            error_code: "RETENTION_EXPIRED",
            updated_at: new Date(),
          });
        await trx("hall_order_audit").insert({
          id: `hoa_${randomUUID()}`,
          venue_id: cart.venue_id,
          master_id: m.id,
          actor_id: input.actor,
          event: "privacy.anonymized",
          reason: input.reason,
          metadata: JSON.stringify({
            retention_days: input.days,
            fields: ["guest_contact", "kitchen_notes"],
          }),
        });
      }
      await trx.raw(
        `update hall_guest_cart set guest_name='',phone='',receipt_email='',items=hall_without_notes(items),quote=hall_without_notes(quote),version=version+1,updated_at=now() where id=?`,
        [cart.id],
      );
      await trx("hall_cart_command").where({ cart_id: cart.id }).delete();
      await trx("hall_privacy_action").insert({
        cart_id: cart.id,
        actor_id: input.actor,
        reason: input.reason,
      });
      processed++;
    }
    await trx("hall_auth_limit")
      .where("expires_at", "<", new Date(Date.now() - 86400000))
      .delete();
    return { eligible: carts.length, processed, batch_limit: 100 };
  });
}
