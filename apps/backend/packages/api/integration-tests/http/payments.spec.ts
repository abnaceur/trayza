import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { randomUUID, randomBytes } from "node:crypto";
import seed from "../../src/scripts/seed";
import { recoverPayments } from "../../src/workflows/recover-payments";
import { trainingOrder } from "../../src/scripts/lib/training-order";
import { accessDb } from "../../src/lib/staff-session";
import { defaultPaymentSettings } from "../../src/lib/payments/schema";
import { restaurantPaymentConfiguration } from "../../src/lib/payments/restaurant-configuration";
import {
  tapAdapter,
  tapSignature,
  verifyTapWebhook,
  assertSubmissionWindow,
} from "../../src/lib/payments/tap";
import {
  encryptPaymentSecret,
  resolvePaymentSecret,
  secretFingerprint,
} from "../../src/lib/payments/secrets";
jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    const fixture = async () => {
      const c = getContainer();
      await seed({ container: c } as any);
      const db = accessDb(c),
        login = async (email: string, actor = "user") => ({
          authorization: `Bearer ${(await api.post(`/auth/${actor}/emailpass`, { email, password: process.env.HALL_DEMO_PASSWORD! })).data.token}`,
        });
      return {
        c,
        db,
        admin: await login("venue@hall.example"),
        vendor: await login("ember@hall.example", "member"),
      };
    };
    it("requires fresh permission and password, versions configuration, redacts credentials and prevents mock live activation", async () => {
      const { db, admin, vendor } = await fixture(),
        settings = defaultPaymentSettings();
      const body = {
        venue_id: "hall_courtyard",
        key: randomUUID(),
        reason: "Training payment setup",
        password: process.env.HALL_DEMO_PASSWORD!,
        command: {
          action: "save",
          expected_version: 0,
          provider: "mock",
          mode: "test",
          merchant_id: "",
          settings,
        },
      };
      expect(
        (
          await api.post("/hall/operations/payments", body, {
            headers: vendor,
            validateStatus: () => true,
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await api.post(
            "/hall/operations/payments",
            { ...body, password: "incorrect-password" },
            { headers: admin, validateStatus: () => true },
          )
        ).status,
      ).toBe(401);
      const saved = (
        await api.post("/hall/operations/payments", body, { headers: admin })
      ).data;
      expect(
        (await api.post("/hall/operations/payments", body, { headers: admin }))
          .data.id,
      ).toBe(saved.id);
      const action = async (action: string) =>
        api.post(
          "/hall/operations/payments",
          { ...body, key: randomUUID(), command: { action, id: saved.id } },
          { headers: admin },
        );
      await action("validate");
      await action("activate");
      expect((await db("hall_payment_configuration").first()).active).toBe(
        true,
      );
      const read = (
        await api.get("/hall/operations/payments?venue_id=hall_courtyard", {
          headers: admin,
        })
      ).data;
      const publicPolicy = (await api.get("/hall/public/policies")).data;
      expect(publicPolicy).not.toHaveProperty("secret_ciphertext");
      expect(read.configurations[0]).not.toHaveProperty("secret_ciphertext");
      expect(read.configurations[0]).not.toHaveProperty("secret_reference");
      await expect(
        db("hall_payment_configuration")
          .where({ id: saved.id })
          .update({ settings: "{}" }),
      ).rejects.toThrow("PAYMENT_CONFIGURATION_IMMUTABLE");
      expect(
        (
          await api.post(
            "/hall/operations/payments",
            {
              ...body,
              key: randomUUID(),
              command: { ...body.command, expected_version: 1, mode: "live" },
            },
            { headers: admin, validateStatus: () => true },
          )
        ).status,
      ).toBe(400);
    });
    it("accepts signed raw Tap webhooks durably once, rejects tampering and retains unmatched events", async () => {
      const { c, db, admin } = await fixture();
      process.env.HALL_PAYMENT_ENCRYPTION_KEY ||=
        randomBytes(32).toString("hex");
      const secret = "sk_test_" + randomBytes(24).toString("hex");
      const saved = (
        await api.post(
          "/hall/operations/payments",
          {
            venue_id: "hall_courtyard",
            key: randomUUID(),
            reason: "Webhook verification rehearsal",
            password: process.env.HALL_DEMO_PASSWORD!,
            command: {
              action: "save",
              expected_version: 0,
              provider: "tap",
              mode: "test",
              merchant_id: "merchant_test",
              secret,
              settings: defaultPaymentSettings(),
            },
          },
          { headers: admin },
        )
      ).data;
      const payload = {
          id: "chg_webhook",
          object: "charge",
          amount: 88,
          currency: "AED",
          status: "CAPTURED",
          reference: { payment: "pay_event", gateway: "gw_event" },
          transaction: { created: Date.now() },
        },
        url = `/hall/payments/webhooks/${saved.id}`,
        headers = { hashstring: tapSignature(payload, secret) };
      expect((await api.post(url, payload, { headers })).data.received).toBe(
        true,
      );
      await api.post(url, payload, { headers });
      expect(await db("hall_payment_webhook")).toHaveLength(1);
      expect(await db("hall_master_order")).toHaveLength(0);
      expect(
        (
          await api.post(
            url,
            { ...payload, amount: 90 },
            { headers, validateStatus: () => true },
          )
        ).status,
      ).toBe(401);
      expect(
        (await db("hall_payment_webhook").first()).safe_payload,
      ).not.toHaveProperty("reference");
      await recoverPayments(c).run({ throwOnError: true, input: {} });
      expect((await db("hall_payment_webhook").first()).attempts).toBe(1);
      expect(await db("hall_master_order")).toHaveLength(0);
    });
    it("refunds only the selected vendor item, reserves pending amounts, rejects cross-vendor access and replays without another refund", async () => {
      const { c, db, admin, vendor } = await fixture(),
        paid = await trainingOrder(c, "table_delivery", undefined, "crumb"),
        dessert =
          (await db("hall_vendor_order")
            .where({ master_id: paid.master_id })
            .where("vendor_name", "Crumb")
            .first()) ||
          (await db("hall_vendor_order")
            .where({ master_id: paid.master_id, total_fils: 2800 })
            .first());
      const body = {
        master_id: paid.master_id,
        key: randomUUID(),
        reason: "Dessert did not arrive",
        allocations: [
          {
            vendor_order_id: dessert.id,
            line_id: dessert.lines[0].line_id,
            amount_fils: 2800,
          },
        ],
        service_fee_fils: 0,
      };
      expect(
        (
          await api.post("/hall/operations/refunds", body, {
            headers: vendor,
            validateStatus: () => true,
          })
        ).status,
      ).toBe(403);
      const results = await Promise.all([
        api.post("/hall/operations/refunds", body, { headers: admin }),
        api.post("/hall/operations/refunds", body, { headers: admin }),
      ]);
      expect(results[0].data.status).toBe("succeeded");
      expect(results[0].data.id).toBe(results[1].data.id);
      expect(await db("hall_refund")).toHaveLength(1);
      expect(
        (await db("hall_master_order").where({ id: paid.master_id }).first())
          .refunded_fils,
      ).toBe(2800);
      expect(
        (await db("hall_vendor_order").where({ id: dessert.id }).first())
          .refunded_fils,
      ).toBe(2800);
      expect(
        (
          await api.post(
            "/hall/operations/refunds",
            { ...body, key: randomUUID() },
            { headers: admin, validateStatus: () => true },
          )
        ).status,
      ).toBe(409);
      await expect(
        db("hall_refund")
          .where({ id: results[0].data.id })
          .update({ amount_fils: 1 }),
      ).rejects.toThrow("REFUND_SNAPSHOT_IMMUTABLE");
    });
    it("enforces mall provider controls, scoped vendor setup and administrator activation", async () => {
      const {db,admin,vendor}=await fixture();
      const own=(await db("hall_food_item").where({id:"hfi_ember_signature"}).first()).vendor_id;
      const other=(await db("hall_food_item").where({id:"hfi_crumb_signature"}).first()).vendor_id;
      const send=(command:any,headers=admin)=>api.post("/hall/operations/payments",{venue_id:"hall_courtyard",key:randomUUID(),password:process.env.HALL_DEMO_PASSWORD!,reason:"Scoped account setup test",command},{headers,validateStatus:()=>true});
      const settings={...defaultPaymentSettings(),merchant_of_record:"restaurant",settlement_mode:"restaurant",commission_bps:0};
      const draft={action:"save",vendor_id:own,expected_version:0,provider:"mock",mode:"test",merchant_id:"",settings};
      expect((await send(draft,vendor)).status).toBe(403);
      const policy={action:"policy",expected_version:0,allowed_providers:["tap"],default_provider:"tap",vendor_setup_enabled:true};
      expect((await send(policy,vendor)).status).toBe(403);
      expect((await send(policy)).status).toBe(200);
      expect((await send(policy)).status).toBe(409);
      expect((await send({...draft,vendor_id:other},vendor)).status).toBe(403);
      expect((await send({...draft,settings:{...settings,policies_approved:true}},vendor)).status).toBe(400);
      const saved=await send(draft,vendor); expect(saved.status).toBe(200);
      expect((await send({action:"validate",id:saved.data.id},vendor)).status).toBe(200);
      expect((await send({action:"activate",id:saved.data.id},vendor)).status).toBe(403);
      expect((await send({action:"activate",id:saved.data.id})).status).toBe(200);
      expect((await api.get(`/hall/operations/payments?venue_id=hall_courtyard&vendor_id=${other}`,{headers:vendor,validateStatus:()=>true})).status).toBe(403);
      const view=(await api.get(`/hall/operations/payments?venue_id=hall_courtyard&vendor_id=${own}`,{headers:vendor})).data;
      expect(view.can_activate).toBe(false); expect(view.configurations).toHaveLength(1);
      expect(view.configurations[0]).not.toHaveProperty("secret_ciphertext");
      expect((await send({action:"policy",expected_version:1,allowed_providers:["ziina"],default_provider:"ziina",vendor_setup_enabled:true})).status).toBe(200);
      expect((await send({...draft,expected_version:1,provider:"tap",merchant_id:"merchant",secret:"sk_test_fixture"})).status).toBe(400);
      expect((await send({action:"deactivate",id:saved.data.id},vendor)).status).toBe(200);
    });
    it("keeps restaurant configurations independently active and rejects cross-mall assignment", async () => {
      const { db, admin } = await fixture();
      const vendors = await db("hall_vendor").where({ venue_id: "hall_courtyard" }).limit(2);
      const settings = { ...defaultPaymentSettings(), merchant_of_record: "restaurant", settlement_mode: "restaurant", commission_bps: 0 };
      const saved: string[] = [];
      for (const [index, vendor] of vendors.entries()) {
        const body = { venue_id: "hall_courtyard", key: randomUUID(), reason: "Restaurant account isolation test", password: process.env.HALL_DEMO_PASSWORD!,
          command: { action: "save", expected_version: index, vendor_id: vendor.id, provider: "mock", mode: "test", merchant_id: "", settings } };
        const response = await api.post("/hall/operations/payments", body, { headers: admin });
        saved.push(response.data.id);
        for (const action of ["validate", "activate"])
          await api.post("/hall/operations/payments", { ...body, key: randomUUID(), command: { action, id: response.data.id } }, { headers: admin });
      }
      expect(await db("hall_payment_configuration").where({ active: true })).toHaveLength(2);
      for (const [index, vendor] of vendors.entries())
        expect((await restaurantPaymentConfiguration(db, "hall_courtyard", vendor.id)).id).toBe(saved[index]);
      expect(await restaurantPaymentConfiguration(db, "another-mall", vendors[0].id)).toBeUndefined();
      const rejected = await api.post("/hall/operations/payments", {
        venue_id: "hall_courtyard", key: randomUUID(), reason: "Invalid restaurant binding", password: process.env.HALL_DEMO_PASSWORD!,
        command: { action: "save", expected_version: 2, vendor_id: "not-in-this-mall", provider: "mock", mode: "test", merchant_id: "", settings },
      }, { headers: admin, validateStatus: () => true });
      expect(rejected.status).toBe(403);
    });
    it("verifies exact Tap amounts, merchant identity, signed webhooks, secret binding and the retry cutoff without contacting Tap", async () => {
      process.env.HALL_PAYMENT_ENCRYPTION_KEY ||=
        randomBytes(32).toString("hex");
      const secret = "sk_test_" + randomBytes(24).toString("hex"),
        config = {
          id: "hpc_test",
          merchant_id: "merchant_test",
          mode: "test" as const,
          settings: defaultPaymentSettings(),
        },
        a = {
          id: "hpa_test",
          external_id: "chg_test",
          amount_fils: 8800,
          cart_id: "cart_test",
          created_at: new Date(),
          snapshot: { guest: { name: "Guest" }, payment: {} },
        },
        payload = {
          id: "chg_test",
          object: "charge",
          amount: 88,
          currency: "AED",
          status: "CAPTURED",
          live_mode: false,
          merchant: { id: "merchant_test" },
          reference: {
            transaction: a.id,
            payment: "pay_test",
            gateway: "gateway_test",
          },
          transaction: { created: Date.now() },
        };
      const raw = Buffer.from(JSON.stringify(payload)),
        signature = tapSignature(payload, secret);
      expect(
        verifyTapWebhook(raw, { hashstring: signature }, secret).external_id,
      ).toBe("chg_test");
      expect(() =>
        verifyTapWebhook(
          Buffer.from(JSON.stringify({ ...payload, amount: 89 })),
          { hashstring: signature },
          secret,
        ),
      ).toThrow("WEBHOOK_SIGNATURE_INVALID");
      const request = jest.fn(
        async () => new Response(JSON.stringify(payload), { status: 200 }),
      );
      const adapter = tapAdapter(
        config,
        secret,
        {
          origin: "https://hall.example",
          apiOrigin: "https://api.hall.example",
        },
        request as any,
      );
      expect(await adapter.verifyPayment(a)).toMatchObject({
        status: "captured",
        amount_fils: 8800,
      });
      request.mockImplementationOnce(
        async () =>
          new Response(
            JSON.stringify({ ...payload, merchant: { id: "wrong" } }),
          ),
      );
      await expect(adapter.verifyPayment(a)).rejects.toThrow(
        "PROVIDER_MERCHANT_MISMATCH",
      );
      expect(() =>
        assertSubmissionWindow({
          created_at: new Date(Date.now() - 24 * 3600000),
        }),
      ).toThrow("PROVIDER_IDEMPOTENCY_WINDOW_EXPIRED");
      expect(() =>
        assertSubmissionWindow({ created_at: new Date() }),
      ).not.toThrow();
      const saved = {
        id: config.id,
        secret_ciphertext: encryptPaymentSecret(secret, config.id),
        secret_fingerprint: secretFingerprint(secret),
      };
      expect(resolvePaymentSecret(saved)).toBe(secret);
      expect(() => resolvePaymentSecret({ ...saved, id: "other" })).toThrow();
    });
  },
});
