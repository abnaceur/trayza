import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { randomUUID } from "node:crypto";
import seed from "../../src/scripts/seed";
import { trainingOrder } from "../../src/scripts/lib/training-order";
import { accessDb } from "../../src/lib/staff-session";
import { privacyRetention } from "../../src/lib/privacy-retention";
jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ getContainer }) => {
    it("anonymizes only aged resolved orders, preserves financial facts and disallows tampering through the redaction exception", async () => {
      const c = getContainer(),
        db = accessDb(c);
      await seed({ container: c } as any);
      const paid = await trainingOrder(c, "table_delivery", {
        name: "Private guest",
        phone: "",
        email: "guest@privacy.test",
      });
      const original = await db("hall_master_order")
          .where({ id: paid.master_id })
          .first(),
        attempt = await db("hall_payment_attempt")
          .where({ id: original.attempt_id })
          .first(),
        cart = await db("hall_guest_cart")
          .where({ id: original.cart_id })
          .first();
      const old = new Date(Date.now() - 100 * 86400000),
        id = randomUUID(),
        cartId = `privacy_cart_${id}`,
        attemptId = `privacy_attempt_${id}`,
        masterId = `privacy_master_${id}`;
      const quote = {
        ...original.quote,
        lines: original.quote.lines.map((line: any) => ({
          ...line,
          notes: "Private kitchen note",
        })),
      };
      await db("hall_guest_cart").insert({
        ...cart,
        id: cartId,
        expires_at: old,
        created_at: old,
        updated_at: old,
        items: JSON.stringify(cart.items),
        quote: JSON.stringify(quote),
      });
      await db("hall_payment_attempt").insert({
        ...attempt,
        id: attemptId,
        cart_id: cartId,
        external_id: `privacy_${id}`,
        command_key: randomUUID(),
        created_at: old,
        updated_at: old,
        snapshot: JSON.stringify({ ...attempt.snapshot, quote }),
      });
      await db("hall_master_order").insert({
        ...original,
        id: masterId,
        cart_id: cartId,
        attempt_id: attemptId,
        number: `privacy-${id}`,
        created_at: old,
        paid_at: old,
        quote: JSON.stringify(quote),
        guest_details: JSON.stringify(original.guest_details),
      });
      for (const v of await db("hall_vendor_order").where({
        master_id: original.id,
      }))
        await db("hall_vendor_order").insert({
          ...v,
          id: `privacy_vendor_${randomUUID()}`,
          master_id: masterId,
          status: "PREPARING",
          lines: JSON.stringify(v.lines),
          created_at: old,
        });
      const input = {
        days: 90,
        execute: false,
        actor: "retention-test",
        reason: "Approved fixture retention",
      };
      expect(await privacyRetention(c, input)).toMatchObject({ eligible: 0 });
      await db("hall_vendor_order")
        .where({ master_id: masterId })
        .update({ status: "DELIVERED" });
      expect(await privacyRetention(c, input)).toMatchObject({
        eligible: 1,
        processed: 0,
      });
      await expect(
        db.raw(
          `update hall_master_order set guest_details=jsonb_build_object('name','','email','','phone','','locale',guest_details->>'locale'),amount_fils=amount_fils+1,version=version+1 where id=?`,
          [masterId],
        ),
      ).rejects.toThrow("MASTER_SNAPSHOT_IMMUTABLE");
      expect(
        await privacyRetention(c, { ...input, execute: true }),
      ).toMatchObject({ processed: 1 });
      const after = await db("hall_master_order")
        .where({ id: masterId })
        .first();
      expect(after.amount_fils).toBe(original.amount_fils);
      expect(after.quote.total_fils).toBe(original.quote.total_fils);
      expect(after.guest_details).toMatchObject({
        name: "",
        email: "",
        phone: "",
      });
      expect(after.quote.lines.every((line: any) => line.notes === "")).toBe(
        true,
      );
      expect(
        (await db("hall_master_order").where({ id: original.id }).first())
          .guest_details.name,
      ).toBe("Private guest");
      expect(
        await privacyRetention(c, { ...input, execute: true }),
      ).toMatchObject({ processed: 0 });
      await expect(
        db("hall_privacy_action").where({ cart_id: cartId }).delete(),
      ).rejects.toThrow("ORDER_AUDIT_IMMUTABLE");
    });
  },
});
