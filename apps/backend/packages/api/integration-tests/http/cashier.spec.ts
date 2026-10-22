import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { randomUUID } from "node:crypto";
import seed from "../../src/scripts/seed";
import { accessDb } from "../../src/lib/staff-session";
import { cashierMenuHash } from "../../src/lib/cashier-menu";
import { settlementReport } from "../../src/lib/settlement-report";
jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    it("routes unpaid cashier orders once, scopes collection, and records balanced cash only after collection", async () => {
      const c = getContainer();
      await seed({ container: c } as any);
      const db = accessDb(c);
      const login = async (email: string, actor = "user") => ({
        authorization: `Bearer ${(await api.post(`/auth/${actor}/emailpass`, { email, password: process.env.HALL_DEMO_PASSWORD! })).data.token}`,
      });
      const admin = await login("venue@hall.example"),
        vendor = await login("ember@hall.example", "member"),
        outsider = await login("crumb@hall.example", "member");
      const vendorId = (
        await db("hall_food_item").where({ id: "hfi_ember_signature" }).first()
      ).vendor_id;
      const enable = {
        action: "enable",
        venue_id: "hall_courtyard",
        vendor_id: vendorId,
        key: randomUUID(),
        reason:
          "Owner authorized cashier payment with immediate kitchen preparation",
      };
      const rejected = await api.post("/hall/operations/cashier", enable, {
        headers: vendor,
        validateStatus: () => true,
      });
      expect(rejected.status).toBe(403);
      const enabled = await api.post("/hall/operations/cashier", enable, {
        headers: admin,
      });
      expect(enabled.data.enabled).toBe(true);
      expect(
        (await api.post("/hall/operations/cashier", enable, { headers: admin }))
          .data,
      ).toEqual(enabled.data);
      // Cashier ordering works without mock or online merchant credentials.
      const mock = process.env.HALL_ENABLE_MOCK;
      process.env.HALL_ENABLE_MOCK = "false";
      try {
        const token = (
          await db("hall_qr_code")
            .where({ table_id: "table_courtyard_12" })
            .first()
        ).token;
        const menu = (
          await api.get(
            `/hall/catalog/hall_courtyard?vendor_id=${vendorId}&summary=true`,
          )
        ).data;
        expect(menu.vendors.find((v: any) => v.id === vendorId)).toMatchObject({
          accepting_orders: true,
          payment_method: "cashier",
        });
        const place = async () => {
          const boot = (
              await api.post("/hall/guest/cart", { action: "read", token })
            ).data,
            headers = { "x-hall-guest": boot.issued_token };
          let cart = (
            await api.post(
              "/hall/guest/cart",
              {
                action: "replace",
                token,
                cart_id: boot.cart.id,
                version: boot.cart.version,
                key: randomUUID(),
                fulfillment: "table_delivery",
                items: [
                  {
                    line_id: randomUUID(),
                    item_id: "hfi_ember_signature",
                    quantity: 1,
                    selected: { size: ["regular"] },
                    notes: "Cashier integration test",
                  },
                ],
              },
              { headers },
            )
          ).data.cart;
          expect(cart.quote).toMatchObject({
            payment_method: "cashier",
            service_fee_fils: 0,
            valid: true,
          });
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
            token,
            cart_id: cart.id,
            version: cart.version,
            key: randomUUID(),
            quote_hash: cart.quote.quote_hash,
          };
          const results = await Promise.all([
            api.post("/hall/guest/checkout", input, { headers }),
            api.post("/hall/guest/checkout", input, { headers }),
          ]);
          expect(results[0].data.order_id).toBe(results[1].data.order_id);
          return { result: results[0].data, headers };
        };
        const { result, headers } = await place();
        expect(result).toMatchObject({
          provider: "cashier",
          status: "pending",
          checkout_url: null,
        });
        let order = await db("hall_master_order")
          .where({ id: result.order_id })
          .first();
        expect(order).toMatchObject({
          payment_status: "unpaid",
          payment_method: "cashier",
          paid_at: null,
          status: "PLACED",
        });
        expect(
          await db("hall_master_order").where({ attempt_id: result.id }),
        ).toHaveLength(1);
        await expect(db("hall_master_order").where({id:order.id}).update({payment_status:"paid",paid_at:new Date()})).rejects.toThrow("CASHIER_COLLECTION_REQUIRED");
        await expect(db("hall_master_order").where({id:order.id}).update({amount_fils:1})).rejects.toThrow("MASTER_SNAPSHOT_IMMUTABLE");
        const sub = await db("hall_vendor_order")
          .where({ master_id: order.id })
          .first();
        expect(
          await db("hall_kitchen_ticket").where({ vendor_order_id: sub.id }),
        ).toHaveLength(1);
        expect(
          await db("hall_ledger_journal").where({ master_id: order.id }),
        ).toHaveLength(0);
        expect(
          await db("hall_mock_transaction").where({ attempt_id: result.id }),
        ).toHaveLength(0);
        expect(
          (
            await api.post(
              "/hall/guest/order-access",
              { master_id: order.id },
              { headers },
            )
          ).status,
        ).toBe(200);
        const body = {
          action: "collect",
          id: order.id,
          key: randomUUID(),
          version: order.version,
          amount_fils: order.amount_fils,
          method: "cash",
        };
        expect(
          (
            await api.post("/hall/operations/cashier", body, {
              headers: outsider,
              validateStatus: () => true,
            })
          ).status,
        ).toBe(403);
        expect(
          (
            await api.post(
              "/hall/operations/cashier",
              { ...body, amount_fils: 1 },
              { headers: vendor, validateStatus: () => true },
            )
          ).status,
        ).toBe(409);
        const collected = await Promise.all([
          api.post("/hall/operations/cashier", body, { headers: vendor }),
          api.post("/hall/operations/cashier", body, { headers: vendor }),
        ]);
        expect(collected[0].data).toEqual(collected[1].data);
        order = await db("hall_master_order").where({ id: order.id }).first();
        expect(order.payment_status).toBe("paid");
        expect(order.paid_at).toBeTruthy();
        const journals = await db("hall_ledger_journal").where({
          master_id: order.id,
        });
        expect(journals).toHaveLength(1);
        expect(journals[0].metadata.collection_model).toBe(
          "restaurant_cashier",
        );
        const entries = await db("hall_ledger_entry").where({
          journal_id: journals[0].id,
        });
        expect(
          entries.reduce((n, e) => n + e.debit_fils - e.credit_fils, 0),
        ).toBe(0);
        expect(entries.some((e) => e.account === "provider_receivable")).toBe(
          false,
        );
        const date = new Intl.DateTimeFormat("en-CA", {
          timeZone: "Asia/Dubai",
          year: "numeric",
          month: "2-digit",
          day: "2-digit",
        }).format(new Date());
        const report = await settlementReport(db, "hall_courtyard", date);
        expect(report.cashier_collected_fils).toBe(order.amount_fils);
        expect(Math.abs(report.restaurant_direct_difference_fils!)).toBe(0);
        expect(report.bank_settlement_verified).toBe(false);
        const second = await place(),
          unpaid = await db("hall_master_order")
            .where({ id: second.result.order_id })
            .first(),
          v = await db("hall_vendor_order")
            .where({ master_id: unpaid.id })
            .first();
        // Expired billing blocks new guest ordering but never strands an existing order.
        await db("hall_billing_account").insert({id:"billing_expired",venue_id:"hall_courtyard",vendor_id:vendorId,mode:"sandbox",email:"billing@example.com",status:"paused"});
        const expiredMenu=(await api.get(`/hall/catalog/hall_courtyard?vendor_id=${vendorId}`)).data;
        expect(expiredMenu.vendors[0].accepting_orders).toBe(false);
        expect(expiredMenu.items).toEqual([]);
        expect(expiredMenu.references).toEqual([]);
        const cancelled = await api.post(
          "/hall/operations/orders",
          {
            command: { action: "transition", status: "REJECTED" },
            id: v.id,
            key: randomUUID(),
            version: v.version,
            reason: "Test cancellation before payment",
          },
          { headers: vendor, validateStatus: () => true },
        );
        expect(cancelled.status).toBe(200);
        expect((await db("hall_payment_attempt").where({id:unpaid.attempt_id}).first()).status).toBe("cancelled");
        expect(
          await db("hall_refund_request").where({ master_id: unpaid.id }),
        ).toHaveLength(0);
        expect(
          (
            await api.post(
              "/hall/operations/cashier",
              { ...body, id: unpaid.id, key: randomUUID(), version: 2 },
              { headers: vendor, validateStatus: () => true },
            )
          ).status,
        ).toBe(409);
        const items = await db("hall_food_item")
            .where({ vendor_id: vendorId, active: true })
            .whereNull("deleted_at"),
          hash = cashierMenuHash(items);
        expect(
          cashierMenuHash(
            items.map((i) => ({ ...i, available: !i.available })),
          ),
        ).toBe(hash);
        expect(
          cashierMenuHash(
            items.map((i) => ({ ...i, price_fils: i.price_fils + 100 })),
          ),
        ).not.toBe(hash);
      } finally {
        process.env.HALL_ENABLE_MOCK = mock;
      }
    });
  },
});
