import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { randomUUID, randomBytes, createHash } from "node:crypto";
import { reorder } from "../../src/workflows/reorder";
import seed from "../../src/scripts/seed";
import { trainingOrder } from "../../src/scripts/lib/training-order";
import { accessDb } from "../../src/lib/staff-session";
import {
  queueNotifications,
  deliverNotifications,
} from "../../src/workflows/notifications";
import {
  encryptNotification,
  decryptNotification,
} from "../../src/lib/notification-provider";
import { financialDocument } from "../../src/lib/financial-document";
import { readableAccent } from "../../src/lib/brand-color";
import { operationalOverview } from "../../src/lib/operational-overview";
jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true", HALL_MAX_VENDORS_PER_VENUE: "5" },
  testSuite: ({ api, getContainer }) => {
    const fixture = async (email = "") => {
      const c = getContainer();
      await seed({ container: c } as any);
      const db = accessDb(c);
      const login = async (email: string, actor = "user") => ({
        authorization: `Bearer ${(await api.post(`/auth/${actor}/emailpass`, { email, password: process.env.HALL_DEMO_PASSWORD! })).data.token}`,
      });
      return {
        c,
        db,
        admin: await login("venue@hall.example"),
        vendor: await login("ember@hall.example", "member"),
        paid: await trainingOrder(c, "table_delivery", {
          name: "Training guest",
          phone: "",
          email,
        }),
      };
    };
    const date = () =>
      new Intl.DateTimeFormat("en-CA", {
        timeZone: "Asia/Dubai",
        year: "numeric",
        month: "2-digit",
        day: "2-digit",
      }).format(new Date());
    it("projects audited destination corrections without changing the receipt or ledger and denies vendor access", async () => {
      const { c, db, admin, vendor, paid } = await fixture(),
        original = await db("hall_master_order")
          .where({ id: paid.master_id })
          .first(),
        body = {
          venue_id: "hall_courtyard",
          key: randomUUID(),
          reason: "Guest moved to another table",
          command: {
            action: "table",
            master_id: paid.master_id,
            version: original.version,
            table_id: "table_courtyard_13",
          },
        };
      await api.post("/hall/operations/overview", body, { headers: admin });
      await api.post("/hall/operations/overview", body, { headers: admin });
      expect(await db("hall_order_correction")).toHaveLength(1);
      expect(
        (await db("hall_master_order").where({ id: paid.master_id }).first())
          .table_id,
      ).toBe(original.table_id);
      expect(await db("hall_ledger_journal")).toHaveLength(1);
      const r = (
        await api.get(
          `/hall/operations/overview?venue_id=hall_courtyard&date=${date()}`,
          { headers: admin },
        )
      ).data;
      expect(r.orders[0].table_id).toBe("table_courtyard_13");
      expect(r.metrics).toMatchObject({
        orders: 1,
        multi_vendor_orders: 0,
        vendor_orders: 1,
        routed_orders: 1,
        manual_corrections: 1,
      });
      expect(r.orders[0]).not.toHaveProperty("guest_details");
      expect(readableAccent("#ffffff")).toBe(false);
      expect(readableAccent("#97452d")).toBe(true);
      expect(readableAccent("url(unsafe)")).toBe(false);
      const attempt = await db("hall_payment_attempt")
        .where({ id: paid.attempt_id })
        .first();
      const documentAttempt = {
        ...attempt,
        provider: "tap",
        snapshot: {
          ...attempt.snapshot,
          payment: {
            settings: {
              invoice_mode: "restaurant_simplified_tax_invoice",
              merchant_of_record: "restaurant",
              invoice_model_approved: true,
              merchant_legal_name: "Fixture supplier",
              merchant_address: "Fixture address",
              merchant_trn: "100000000000001",
            },
          },
        },
      };
      expect(
        financialDocument(original, documentAttempt, "test", [], []).kind,
      ).toBe("receipt");
      expect(
        financialDocument(original, documentAttempt, "live", [], []),
      ).toMatchObject({
        kind: "tax_invoice",
        vat_fils: original.quote.vat_fils,
      });
      expect(
        financialDocument(
          { ...original, amount_fils: 1000001 },
          documentAttempt,
          "live",
          [],
          [],
        ).kind,
      ).toBe("receipt");

      expect(r.health).toMatchObject({
        unposted_paid_orders: 0,
        tables_without_active_qr: 0,
        failed_kitchen_routes: 0,
      });
      const emberOrder = await db("hall_vendor_order")
        .where({ master_id: paid.master_id, total_fils: 4200 })
        .first();
      const analyticsUrl = `/hall/operations/analytics?venue_id=hall_courtyard&date=${date()}`;
      expect(
        (
          await api.get(analyticsUrl, {
            headers: vendor,
            validateStatus: () => true,
          })
        ).status,
      ).toBe(403);
      const analytics = (
        await api.get(analyticsUrl + `&vendor_id=${emberOrder.vendor_id}`, {
          headers: vendor,
        })
      ).data;
      expect(analytics).toMatchObject({
        vendor_orders: 1,
        master_orders: 1,
        gross_fils: 4200,
      });
      expect(analytics.products).toHaveLength(1);
      expect(analytics.products[0].id).toBe("hfi_ember_signature");
      expect(
        analytics.hourly.reduce((n: number, h: any) => n + Number(h.orders), 0),
      ).toBe(1);

      expect(
        (
          await api.get(
            `/hall/operations/overview?venue_id=hall_courtyard&date=${date()}`,
            { headers: vendor, validateStatus: () => true },
          )
        ).status,
      ).toBe(403);
      await expect(
        db("hall_order_correction").update({ reason: "tamper" }),
      ).rejects.toThrow();
      await expect(
        db("hall_operation_audit").update({ reason: "tamper" }),
      ).rejects.toThrow();
    });
    it("creates one closed vendor on command replay, enforces configured capacity and routes refund requests to the venue", async () => {
      const { c, db, admin, vendor, paid } = await fixture();
      const create = {
        venue_id: "hall_courtyard",
        key: randomUUID(),
        reason: "Onboard pilot kitchen",
        name: "Garden",
        name_ar: "حديقة",
        email: "garden@hall.example",
        position: 5,
        contract_reference: "PILOT-5",
      };
      const first = (
        await api.post("/hall/operations/vendors", create, { headers: admin })
      ).data;
      expect(
        (await api.post("/hall/operations/vendors", create, { headers: admin }))
          .data,
      ).toEqual(first);
      expect(
        await db("hall_vendor").where({ venue_id: "hall_courtyard" }),
      ).toHaveLength(5);
      expect(
        (await db("hall_vendor_menu").where({ vendor_id: first.id }).first())
          .closed,
      ).toBe(true);
      expect(
        (
          await api.post(
            "/hall/operations/vendors",
            { ...create, key: randomUUID(), name: "Sixth" },
            { headers: admin, validateStatus: () => true },
          )
        ).status,
      ).toBe(409);
      const ember =
        (await db("hall_vendor_order")
          .where({ master_id: paid.master_id, vendor_name: "Ember Grill" })
          .first()) ||
        (await db("hall_vendor_order")
          .where({ master_id: paid.master_id })
          .orderBy("total_fils", "desc")
          .first());
      const request = {
        venue_id: "hall_courtyard",
        key: randomUUID(),
        reason: "Guest requested cancellation",
        command: { action: "refund_request", vendor_order_id: ember.id },
      };
      await api.post("/hall/operations/overview", request, { headers: vendor });
      await api.post("/hall/operations/overview", request, { headers: vendor });
      expect(await db("hall_refund_request")).toHaveLength(1);
      // A different restaurant has its own checkout; retain the ownership-denial check.
      const otherPayment = await trainingOrder(
        c,
        "table_delivery",
        undefined,
        "crumb",
      );
      const foreign = await db("hall_vendor_order")
        .where({ master_id: otherPayment.master_id })
        .first();
      expect(
        (
          await api.post(
            "/hall/operations/overview",
            {
              ...request,
              key: randomUUID(),
              command: {
                action: "refund_request",
                vendor_order_id: foreign.id,
              },
            },
            { headers: vendor, validateStatus: () => true },
          )
        ).status,
      ).toBe(403);
    });
    it("protects notification content, retries failed SMS independently and sends fictional email through Mailpit", async () => {
      const { c, db, admin, paid } = await fixture("guest@hall.example");
      const id = "notification-test",
        secret = encryptNotification(id, {
          recipient: "guest@hall.example",
          text: "Receipt",
        });
      expect(secret).not.toContain("guest@hall.example");
      expect(decryptNotification(id, secret).text).toBe("Receipt");
      expect(() => decryptNotification("other-id", secret)).toThrow();
      await db("hall_notification").insert({
        id: "fictional-mail",
        venue_id: "hall_courtyard",
        master_id: paid.master_id,
        event_key: "test:email",
        channel: "email",
        payload_ciphertext: encryptNotification("fictional-mail", {
          recipient: "guest@hall.example",
          subject: "Pilot notification test",
          text: "Fictional receipt",
        }),
        available_at: new Date(),
      });
      const sent = await deliverNotifications(c).run({ input: { limit: 1 } });
      expect(sent.result.sent).toBe(1);
      await db("hall_notification").insert({
        id: "no-sms-provider",
        venue_id: "hall_courtyard",
        master_id: paid.master_id,
        event_key: "test:sms",
        channel: "sms",
        payload_ciphertext: encryptNotification("no-sms-provider", {
          recipient: "+971500000000",
          subject: "Test",
          text: "Fictional",
        }),
        available_at: new Date(),
      });
      const failure = await deliverNotifications(c).run({
        input: { limit: 1 },
      });
      expect(failure.result.failed).toBe(1);
      expect(
        (await db("hall_notification").where({ id: "no-sms-provider" }).first())
          .attempts,
      ).toBe(1);
      expect(
        (await db("hall_master_order").where({ id: paid.master_id }).first())
          .status,
      ).toBe("PAID");
      await api.post(
        "/hall/operations/overview",
        {
          venue_id: "hall_courtyard",
          key: randomUUID(),
          reason: "Configure test notification template",
          command: {
            action: "settings",
            version: 0,
            email_receipts: true,
            sms_updates: false,
            browser_updates: false,
            acknowledgement_seconds: 60,
            late_seconds: 300,
            offline_seconds: 45,
            alert_email: "",
            notification_templates: {
              confirmation: {
                en: "Receipt {{order_number}} · AED {{total_amount}}",
                ar: "إيصال {{order_number}}",
              },
            },
          },
        },
        { headers: admin },
      );
      await queueNotifications(c).run({ input: {} });
      await queueNotifications(c).run({ input: {} });
      const queued = await db("hall_notification").where({
        event_key: `confirmation:${paid.master_id}:email`,
      });
      expect(queued).toHaveLength(1);
      expect(
        decryptNotification(queued[0].id, queued[0].payload_ciphertext).text,
      ).toContain("Receipt");
    });
    it("reorders at current prices, skips sold-out items, preserves an existing basket and rejects invalid tracking access", async () => {
      const { c, db, paid } = await fixture(),
        token = randomBytes(32).toString("base64url");
      await db("hall_tracking_token").insert({
        id: "track-reorder",
        master_id: paid.master_id,
        token_hash: createHash("sha256").update(token).digest("hex"),
        expires_at: new Date(Date.now() + 3600000),
      });
      await db("hall_food_item")
        .where({ id: "hfi_ember_signature" })
        .update({ price_fils: 4500 });
      await db("hall_food_item")
        .where({ id: "hfi_crumb_signature" })
        .update({ available: false });
      const data = {
        master_id: paid.master_id,
        tracking_token: token,
        key: randomUUID(),
        replace_existing: false,
      };
      const first = (
        await reorder(c).run({
          throwOnError: true,
          input: { credential: paid.credential, data },
        })
      ).result;
      expect(first.skipped).toBe(0);
      expect(first.cart.items).toHaveLength(1);
      expect(first.cart.quote.total_fils).toBe(4500);
      const again = (
        await reorder(c).run({
          throwOnError: true,
          input: { credential: paid.credential, data },
        })
      ).result;
      expect(again.cart.version).toBe(first.cart.version);
      const next = (
        await reorder(c).run({
          throwOnError: true,
          input: {
            credential: paid.credential,
            data: { ...data, key: randomUUID() },
          },
        })
      ).result;
      expect(next.needs_confirmation).toBe(true);
      await db("hall_food_item")
        .where({ id: "hfi_ember_signature" })
        .update({ available: false });
      const soldOut = (
        await reorder(c).run({
          throwOnError: true,
          input: {
            credential: paid.credential,
            data: { ...data, key: randomUUID(), replace_existing: true },
          },
        })
      ).result;
      expect(soldOut.skipped).toBe(1);
      // An unavailable reorder must not erase the guest's existing basket.
      expect(soldOut.cart.items).toHaveLength(1);
      await expect(
        reorder(c).run({
          throwOnError: true,
          input: {
            credential: paid.credential,
            data: {
              ...data,
              tracking_token: randomBytes(32).toString("base64url"),
            },
          },
        }),
      ).rejects.toMatchObject({ message: "TRACKING_UNAVAILABLE" });
    });
  },
});
