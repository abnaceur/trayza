import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { randomUUID } from "node:crypto";
import { accessDb } from "../../src/lib/staff-session";
import seed from "../../src/scripts/seed";
import { trainingOrder } from "../../src/scripts/lib/training-order";
import { createCheckoutAttempt } from "../../src/workflows/checkout-attempt";
import { confirmPayment } from "../../src/workflows/confirm-payment";
import { mockPaymentOutcome } from "../../src/workflows/mock-payment";
import { routeKitchenOutbox } from "../../src/workflows/route-kitchen";
jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    const fixture = async () => {
      const c = getContainer();
      await seed({ container: c } as any);
      const db = accessDb(c),
        token = (
          await db("hall_qr_code")
            .where({ table_id: "table_courtyard_12" })
            .first()
        ).token;
      const boot = (
          await api.post("/hall/guest/cart", { action: "read", token })
        ).data,
        credential = boot.issued_token,
        headers = { "x-hall-guest": credential };
      let cart = (
        await api.post(
          "/hall/guest/cart",
          {
            action: "replace",
            token,
            cart_id: boot.cart.id,
            version: 1,
            key: randomUUID(),
            fulfillment: "table_delivery",
            items: ["ember"].map((slug) => ({
              line_id: randomUUID(),
              item_id: `hfi_${slug}_signature`,
              quantity: 1,
              selected: { size: ["regular"] },
              notes: slug === "ember" ? "No onions" : "",
            })),
          },
          { headers },
        )
      ).data.cart;
      cart = (
        await api.post(
          "/hall/guest/cart",
          {
            action: "prepare",
            token,
            cart_id: cart.id,
            version: cart.version,
            key: randomUUID(),
            quote_hash: cart.quote.quote_hash,
            contact: { name: "Test Guest", phone: "", email: "" },
            locale: "en",
            accept_terms: true,
          },
          { headers },
        )
      ).data.cart;
      const input = {
        credential,
        data: {
          token,
          cart_id: cart.id,
          version: cart.version,
          key: randomUUID(),
          quote_hash: cart.quote.quote_hash,
        },
      };
      const login = async (email: string, actor = "member") => ({
        authorization: `Bearer ${(await api.post(`/auth/${actor}/emailpass`, { email, password: process.env.HALL_DEMO_PASSWORD! })).data.token}`,
      });
      const capture = async () => {
        const { result: a } = await createCheckoutAttempt(c).run({ input });
        await mockPaymentOutcome(c).run({
          input: { attempt_id: a.id, outcome: "captured" },
        });
        const { result } = await confirmPayment(c).run({
          input: { attempt_id: a.id },
        });
        return { attempt: a, order: result };
      };
      return { c, db, token, headers, input, login, capture };
    };
    it("creates no unpaid orders and exactly one paid restaurant order and durable route under concurrent replay", async () => {
      const { c, db, input } = await fixture();
      const attempts = await Promise.all([
        createCheckoutAttempt(c).run({ input }),
        createCheckoutAttempt(c).run({ input }),
      ]);
      expect(attempts[0].result.id).toBe(attempts[1].result.id);
      const a = attempts[0].result;
      expect(
        (await confirmPayment(c).run({ input: { attempt_id: a.id } })).result
          .status,
      ).toBe("pending");
      expect(await db("hall_master_order")).toHaveLength(0);
      expect(
        (
          await createCheckoutAttempt(c).run({
            input: { ...input, data: { ...input.data, key: randomUUID() } },
          })
        ).result.id,
      ).toBe(a.id);
      await expect(
        db("hall_master_order").insert({
          id: "bad",
          cart_id: a.cart_id,
          attempt_id: a.id,
          venue_id: a.venue_id,
          session_id: a.session_id,
          number: "bad",
          table_id: "table_courtyard_12",
          table_label: "12",
          table_label_ar: "12",
          fulfillment: "pickup",
          amount_fils: 8800,
          quote: "{}",
          guest_details: "{}",
          scanned_at: new Date(),
          paid_at: new Date(),
        }),
      ).rejects.toThrow("CAPTURE_REQUIRED");
      await mockPaymentOutcome(c).run({
        input: { attempt_id: a.id, outcome: "captured" },
      });
      const results = await Promise.all([
        confirmPayment(c).run({ input: { attempt_id: a.id } }),
        confirmPayment(c).run({ input: { attempt_id: a.id } }),
      ]);
      expect(results[0].result.order_id).toBe(results[1].result.order_id);
      expect(await db("hall_master_order")).toHaveLength(1);
      expect(await db("hall_vendor_order")).toHaveLength(1);
      expect(await db("hall_outbox")).toHaveLength(1);
      expect(
        (await db("hall_guest_cart").where({ id: a.cart_id }).first()).status,
      ).toBe("converted");
      await Promise.all([
        routeKitchenOutbox(c).run({ input: {} }),
        routeKitchenOutbox(c).run({ input: {} }),
      ]);
      expect(await db("hall_kitchen_ticket")).toHaveLength(1);
      expect(await db("hall_outbox").where({ status: "done" })).toHaveLength(1);
      const master = await db("hall_master_order").first();
      await expect(
        db("hall_master_order")
          .where({ id: master.id })
          .update({ amount_fils: 1 }),
      ).rejects.toThrow("MASTER_SNAPSHOT_IMMUTABLE");
      await expect(db("hall_order_audit").delete()).rejects.toThrow(
        "ORDER_AUDIT_IMMUTABLE",
      );
    });
    it("rolls back the complete paid-order write set on a routing publication failure and safely retries", async () => {
      const { c, db, input } = await fixture(),
        { result: a } = await createCheckoutAttempt(c).run({ input });
      await mockPaymentOutcome(c).run({
        input: { attempt_id: a.id, outcome: "captured" },
      });
      await db.raw(
        "create function hall_test_fail_outbox() returns trigger language plpgsql as $$ begin raise exception 'SIMULATED_OUTBOX_FAILURE'; end $$; create trigger hall_test_outbox before insert on hall_outbox for each row execute function hall_test_fail_outbox()",
      );
      try {
        await expect(
          confirmPayment(c).run({
            throwOnError: true,
            input: { attempt_id: a.id },
          }),
        ).rejects.toMatchObject({
          message: expect.stringContaining("SIMULATED_OUTBOX_FAILURE"),
        });
        expect(await db("hall_master_order")).toHaveLength(0);
        expect(await db("hall_vendor_order")).toHaveLength(0);
        expect(
          (await db("hall_payment_attempt").where({ id: a.id }).first()).status,
        ).toBe("pending");
      } finally {
        await db.raw(
          "drop trigger hall_test_outbox on hall_outbox; drop function hall_test_fail_outbox()",
        );
      }
      expect(
        (await confirmPayment(c).run({ input: { attempt_id: a.id } })).result
          .status,
      ).toBe("captured");
      expect(await db("hall_master_order")).toHaveLength(1);
      expect(await db("hall_vendor_order")).toHaveLength(1);
    });
    it("rejects wrong provider amount and currency without creating orders or unlocking an ambiguous payment", async () => {
      const { c, db, input } = await fixture(),
        { result: a } = await createCheckoutAttempt(c).run({ input });
      await db("hall_mock_transaction")
        .where({ attempt_id: a.id })
        .update({ amount_fils: 1, currency: "USD", status: "captured" });
      expect(
        (await confirmPayment(c).run({ input: { attempt_id: a.id } })).result
          .status,
      ).toBe("review");
      expect(await db("hall_master_order")).toHaveLength(0);
      expect(
        (await db("hall_guest_cart").where({ id: a.cart_id }).first()).status,
      ).toBe("locked");
      expect(
        await db("hall_order_audit").where({
          event: "payment.verification_failed",
        }),
      ).toHaveLength(1);
    });
    it("retains the paid snapshot after menu changes and retries failed kitchen delivery without duplicate tickets", async () => {
      const { c, db, input, login } = await fixture(),
        { result: a } = await createCheckoutAttempt(c).run({ input });
      await db("hall_food_item")
        .where({ id: "hfi_ember_signature" })
        .update({ price_fils: 9900, available: false });
      await mockPaymentOutcome(c).run({
        input: { attempt_id: a.id, outcome: "captured" },
      });
      const paid = await confirmPayment(c).run({ input: { attempt_id: a.id } });
      expect(paid.result.status).toBe("captured");
      const v = await db("hall_vendor_order")
        .where({ total_fils: 4200 })
        .first();
      expect(v.lines[0].notes).toBe("No onions");
      await db("hall_vendor")
        .where({ id: v.vendor_id })
        .update({ active: false });
      const first = await routeKitchenOutbox(c).run({ input: {} });
      expect(first.result).toEqual({ delivered: 0, failed: 1 });
      expect(await db("hall_kitchen_ticket")).toHaveLength(0);
      expect(
        (await db("hall_outbox").where({ aggregate_id: v.id }).first())
          .error_code,
      ).toBe("KITCHEN_ROUTING_FAILED");
      for (let n = 1; n < 8; n++) {
        await db("hall_outbox")
          .where({ aggregate_id: v.id })
          .update({ available_at: new Date(0) });
        await routeKitchenOutbox(c).run({ input: {} });
      }
      const failedEvent = await db("hall_outbox")
        .where({ aggregate_id: v.id })
        .first();
      expect(failedEvent.status).toBe("failed");
      const admin = await login("venue@hall.example", "user");
      expect(
        (
          await api.get(`/hall/operations/routing?venue_id=${v.venue_id}`, {
            headers: admin,
          })
        ).data.events,
      ).toHaveLength(1);
      await db("hall_vendor")
        .where({ id: v.vendor_id })
        .update({ active: true });
      expect(
        (
          await api.post(
            "/hall/operations/routing",
            {
              id: failedEvent.id,
              key: randomUUID(),
              attempts: 8,
              reason: "Kitchen destination restored",
            },
            { headers: admin },
          )
        ).status,
      ).toBe(200);
      await routeKitchenOutbox(c).run({ input: {} });
      await routeKitchenOutbox(c).run({ input: {} });
      expect(await db("hall_kitchen_ticket")).toHaveLength(1);
    });
    it("scopes kitchen tickets and transitions, rejects stale writes and creates an attributable rejection refund request", async () => {
      const { c, db, capture, login } = await fixture();
      await capture();
      await routeKitchenOutbox(c).run({ input: {} });
      const ember = await db("hall_food_item")
          .where({ id: "hfi_ember_signature" })
          .first(),
        order = await db("hall_vendor_order")
          .where({ vendor_id: ember.vendor_id })
          .first(),
        headers = await login("ember@hall.example"),
        other = await login("squeeze@hall.example");
      const url = `/hall/operations/orders?venue_id=${order.venue_id}&vendor_id=${order.vendor_id}`,
        r = await api.get(url, { headers });
      expect(r.data.orders).toHaveLength(1);
      expect(r.data.orders[0].lines[0]).toMatchObject({
        name: "Ember smash burger",
        notes: "No onions",
      });
      expect(r.data.orders[0]).not.toHaveProperty("guest_details");
      expect(r.data.orders[0].lines[0]).not.toHaveProperty("total_fils");
      expect(
        (await api.get(url, { headers: other, validateStatus: () => true }))
          .status,
      ).toBe(403);
      const command = {
        id: order.id,
        version: 1,
        key: randomUUID(),
        reason: "Kitchen acknowledges paid ticket",
        command: { action: "transition", status: "ACCEPTED" },
      };
      expect(
        (
          await api.post("/hall/operations/orders", command, {
            headers: other,
            validateStatus: () => true,
          })
        ).status,
      ).toBe(403);
      const responses = await Promise.all([
        api.post("/hall/operations/orders", command, { headers }),
        api.post("/hall/operations/orders", command, { headers }),
      ]);
      expect(responses.map((r) => r.data.version)).toEqual([2, 2]);
      expect(
        (
          await api.post(
            "/hall/operations/orders",
            { ...command, key: randomUUID() },
            { headers, validateStatus: () => true },
          )
        ).status,
      ).toBe(409);
      expect(
        (
          await api.post(
            "/hall/operations/orders",
            {
              ...command,
              key: randomUUID(),
              version: 2,
              command: { action: "transition", status: "DELIVERED" },
            },
            { headers, validateStatus: () => true },
          )
        ).status,
      ).toBe(403);
      const secondPayment = await trainingOrder(c, "table_delivery", undefined, "crumb");
      const second = await db("hall_vendor_order")
          .where({ master_id: secondPayment.master_id })
          .first(),
        admin = await login("venue@hall.example", "user");
      expect(
        (
          await api.post(
            "/hall/operations/orders",
            {
              id: second.id,
              version: 1,
              key: randomUUID(),
              reason: "Ingredient unavailable after payment",
              command: { action: "transition", status: "REJECTED" },
            },
            { headers: admin },
          )
        ).status,
      ).toBe(200);
      expect(
        await db("hall_order_audit").where({
          vendor_order_id: second.id,
          event: "refund.requested",
        }),
      ).toHaveLength(1);
      expect((await db("hall_master_order").first()).refunded_fils).toBe(0);
    });
    it("unlocks only a verified failed attempt and requires a fresh consented quote before retrying", async () => {
      const { c, db, input } = await fixture(),
        { result: a } = await createCheckoutAttempt(c).run({ input });
      await mockPaymentOutcome(c).run({
        input: { attempt_id: a.id, outcome: "failed" },
      });
      await confirmPayment(c).run({ input: { attempt_id: a.id } });
      const cart = await db("hall_guest_cart").where({ id: a.cart_id }).first();
      expect(cart.status).toBe("open");
      expect(cart.terms_accepted_at).toBeNull();
      expect(await db("hall_master_order")).toHaveLength(0);
      await expect(
        createCheckoutAttempt(c).run({
          throwOnError: true,
          input: {
            ...input,
            data: { ...input.data, key: randomUUID(), version: cart.version },
          },
        }),
      ).rejects.toMatchObject({ message: "PRICE_CHANGED_REVIEW" });
    });
  },
});
