import { registerSubscription } from "../../src/lib/billing/signup";
import { subscriptionQuote } from "../../src/lib/billing/quote";
import { manageMenu } from "../../src/workflows/menu-management";
import { GET as analyticsRoute } from "../../src/api/hall/operations/analytics/route";
import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { Modules } from "@medusajs/framework/utils";
import { randomBytes, randomUUID } from "node:crypto";
import Stripe from "stripe";
import { accessDb } from "../../src/lib/staff-session";
import {
  manageBilling,
  runBillingCommand,
} from "../../src/workflows/billing-command";
import {
  receiveBillingEvent,
  reconcileBilling,
} from "../../src/workflows/billing-events";
import {
  billingEntitlements,
  locationFeatures,
} from "../../src/lib/billing/access";
import { syncBillingAccount } from "../../src/lib/billing/sync";
import { billingCatalog, readBilling } from "../../src/lib/billing/reads";
import {
  encryptPaymentSecret,
  secretFingerprint,
} from "../../src/lib/payments/secrets";
import { billingStripe } from "../../src/lib/billing/stripe";

jest.mock("../../src/lib/billing/stripe", () => ({
  ...jest.requireActual("../../src/lib/billing/stripe"),
  billingStripe: jest.fn(),
}));
jest.setTimeout(180000);

function fakeStripe() {
  const subscriptions: any[] = [],
    prices: any[] = [],
    sessions: any[] = [];
  const schedules: any[] = [],
    invoices: any[] = [],
    cache = new Map<string, any>();
  const coupons: any[] = [],
    promotions: any[] = [];
  const once = (fn: (params: any) => any) =>
    jest.fn(async (p: any, o: any) => {
      if (cache.has(o?.idempotencyKey)) return cache.get(o.idempotencyKey);
      const result = fn(p);
      cache.set(o?.idempotencyKey, result);
      return result;
    });
  const now = Math.floor(Date.now() / 1000);
  const api: any = {
    products: {
      retrieve: jest.fn(async (id: string) => ({ id })),
      create: once((p) => p),
    },
    prices: {
      list: jest.fn(async (p: any) => ({
        data: prices.filter((x) => p.lookup_keys.includes(x.lookup_key)),
      })),
      create: once((p) => {
        const row = { ...p, id: `price_${prices.length}`, livemode: false };
        prices.push(row);
        return row;
      }),
    },
    customers: {
      create: once((p) => ({
        ...p,
        id: `cus_${randomUUID()}`,
        livemode: false,
      })),
    },
    subscriptions: {
      list: jest.fn(async (p: any) => ({
        data: subscriptions.filter((s) => s.customer === p.customer),
      })),
      retrieve: jest.fn(async (id: string) =>
        subscriptions.find((s) => s.id === id),
      ),
      create: once((p) => {
        const sub = {
          ...p,
          id: `sub_${subscriptions.length}`,
          livemode: false,
          status: "trialing",
          trial_start: now,
          trial_end: now + 14 * 86400,
          cancel_at_period_end: false,
          schedule: null,
          discounts: [],
          items: {
            data: [
              {
                id: "si_fixture",
                quantity: 1,
                price: { id: p.items[0].price },
                current_period_start: now,
                current_period_end: now + 14 * 86400,
              },
            ],
          },
          latest_invoice: { status: "paid", created: now },
        };
        subscriptions.push(sub);
        return sub;
      }),
      update: jest.fn(async (id: string, p: any) =>
        Object.assign(
          subscriptions.find((s) => s.id === id),
          p,
        ),
      ),
      cancel: jest.fn(async (id: string) =>
        Object.assign(
          subscriptions.find((s) => s.id === id),
          { status: "canceled" },
        ),
      ),
      resume: jest.fn(async (id: string) =>
        Object.assign(
          subscriptions.find((s) => s.id === id),
          { status: "active" },
        ),
      ),
    },
    paymentIntents: { list: jest.fn(async () => ({ data: [] })) },
    invoices: {
      list: jest.fn(async () => ({ data: invoices })),
      createPreview: jest.fn(async (p: any) => {
        const amount = p.subscription_details.items[0].price_data.unit_amount;
        const promotion = promotions.find(
          (o) => o.id === p.discounts[0].promotion_code,
        );
        const coupon = coupons.find((c) => c.id === promotion.promotion.coupon);
        const discount = coupon.percent_off
          ? Math.round((amount * coupon.percent_off) / 100)
          : Math.min(amount, coupon.amount_off);
        return {
          currency: "aed",
          livemode: false,
          subtotal: amount,
          total_discount_amounts: [{ amount: discount }],
        };
      }),
    },
    checkout: {
      sessions: {
        create: once((p) => {
          const price = prices.find((x) => x.id === p.line_items[0].price);
          const promotion = promotions.find(
            (x) => x.id === p.discounts?.[0]?.promotion_code,
          );
          const coupon = coupons.find(
            (x) => x.id === promotion?.promotion.coupon,
          );
          const row = {
            ...p,
            currency: "aed",
            livemode: false,
            amount_subtotal: price.unit_amount,
            total_details: {
              amount_discount: coupon
                ? coupon.percent_off
                  ? Math.round((price.unit_amount * coupon.percent_off) / 100)
                  : Math.min(price.unit_amount, coupon.amount_off)
                : 0,
            },
            id: `cs_${sessions.length}`,
            status: "open",
            url: "https://checkout.stripe.com/c/pay/fixture",
          };
          sessions.push(row);
          return row;
        }),
        retrieve: jest.fn(async (id: string) =>
          sessions.find((s) => s.id === id),
        ),
        expire: jest.fn(async (id: string) =>
          Object.assign(
            sessions.find((s) => s.id === id),
            { status: "expired" },
          ),
        ),
      },
    },
    billingPortal: {
      configurations: { create: once((p) => ({ ...p, id: "bpc_fixture" })) },
      sessions: {
        create: once((p) => ({
          ...p,
          id: "bps_fixture",
          url: "https://billing.stripe.com/p/session/fixture",
        })),
      },
    },
    coupons: {
      create: once((p) => {
        const c = {
          duration_in_months: null,
          ...p,
          valid: true,
          livemode: false,
          times_redeemed: 0,
        };
        coupons.push(c);
        return c;
      }),
      retrieve: jest.fn(async (id: string) => coupons.find((c) => c.id === id)),
    },
    promotionCodes: {
      create: once((p) => {
        const o = {
          ...p,
          id: `promo_${randomUUID()}`,
          active: true,
          livemode: false,
          times_redeemed: 0,
        };
        promotions.push(o);
        return o;
      }),
      retrieve: jest.fn(async (id: string) =>
        promotions.find((o) => o.id === id),
      ),
      update: jest.fn(async (id: string, p: any) =>
        Object.assign(
          promotions.find((o) => o.id === id),
          p,
        ),
      ),
    },
    subscriptionSchedules: {
      create: once((p) => {
        const row = { id: `sched_${schedules.length}`, phases: [] };
        schedules.push(row);
        subscriptions.find((s) => s.id === p.from_subscription).schedule =
          row.id;
        return row;
      }),
      update: jest.fn(async (id: string, p: any) =>
        Object.assign(
          schedules.find((s) => s.id === id),
          p,
        ),
      ),
      retrieve: jest.fn(async (id: string) =>
        schedules.find((s) => s.id === id),
      ),
      release: jest.fn(async (id: string) => {
        subscriptions
          .filter((s) => s.schedule === id)
          .forEach((s) => (s.schedule = null));
        return {};
      }),
    },
  };
  return {
    api,
    subscriptions,
    prices,
    sessions,
    schedules,
    invoices,
    coupons,
    promotions,
  };
}
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true", HALL_BILLING_MODE: "sandbox" },
  testSuite: ({ api, getContainer }) => {
    async function fixture() {
      const c = getContainer(),
        db = accessDb(c),
        mock = fakeStripe();
      (billingStripe as jest.Mock).mockResolvedValue(mock.api);
      const email = `subscriptions-${randomUUID()}@hall.example`,
        password = randomBytes(24).toString("hex");
      const user = await c.resolve(Modules.USER).createUsers({ email });
      const auth = c.resolve(Modules.AUTH),
        registration = await auth.register("emailpass", {
          body: { email, password },
        });
      const identityId = registration.authIdentity!.id;
      await auth.updateAuthIdentities({
        id: identityId,
        app_metadata: { user_id: user.id },
      });
      await db("hall_assignment").insert({
        id: `ha_${randomUUID()}`,
        actor_type: "user",
        actor_id: user.id,
        role: "platform_admin",
        created_by: "test",
      });
      const venueId = `hall_${randomUUID()}`,
        vendorId = `vendor_${randomUUID()}`;
      await db("hall_venue").insert({
        id: venueId,
        name: "Billing restaurant",
      });
      await db("hall_vendor").insert({
        id: vendorId,
        venue_id: venueId,
        seller_id: "seller_fixture",
      });
      await db("hall_vendor_menu").insert({
        id: `menu_${randomUUID()}`,
        vendor_id: vendorId,
        venue_id: venueId,
        name: "Test restaurant",
        name_ar: "مطعم الاختبار",
      });
      const actor = {
        actorType: "user",
        actorId: user.id,
        identityId,
        mfaVerified: true,
      };
      const run = (command: any, patch: any = {}) =>
        manageBilling(c).run({
          throwOnError: true,
          input: {
            actor,
            data: {
              key: randomUUID(),
              mode: "sandbox",
              reason: "Integration billing operation",
              password,
              command,
              ...patch,
            },
          },
        });
      const enroll = () =>
        run({ action: "enroll", vendor_id: vendorId, email });
      const account = async () =>
        db("hall_billing_account")
          .where({ vendor_id: vendorId, mode: "sandbox" })
          .first();
      const trial = async () => {
        await enroll();
        const a = await account();
        await run({
          action: "trial",
          account_id: a.id,
          price_id: "hbp_sandbox_service_month",
        });
        return account();
      };
      return {
        c,
        db,
        mock,
        actor,
        user,
        password,
        run,
        enroll,
        account,
        trial,
        vendorId,
        venueId,
      };
    }
    async function signupFixture() {
      const f = await fixture();
      process.env.HALL_PAYMENT_ENCRYPTION_KEY ||=
        randomBytes(32).toString("hex");
      const secret = `sk_test_${randomBytes(24).toString("hex")}`,
        webhook = `whsec_${randomBytes(24).toString("hex")}`;
      await f.db("hall_stripe_billing_configuration").insert({
        id: "stripe_sandbox",
        version: 1,
        secret_ciphertext: encryptPaymentSecret(secret, "stripe_sandbox:api"),
        secret_fingerprint: secretFingerprint(secret),
        webhook_ciphertext: encryptPaymentSecret(
          webhook,
          "stripe_sandbox:webhook",
        ),
        webhook_fingerprint: secretFingerprint(webhook),
      });
      const input = {
        key: randomUUID(),
        email: `owner-${randomUUID()}@example.com`,
        password: randomBytes(24).toString("hex"),
        owner_name: "Test Owner",
        restaurant_name: "Signup Restaurant",
        restaurant_name_ar: "مطعم تجريبي",
        plan_code: "menu",
        interval: "month",
        consent: true,
      };
      return { ...f, input };
    }
    it("creates an isolated restaurant owner, resumes safely, and keeps both environments locked before payment", async () => {
      const f = await signupFixture();
      const registration = await api.post(
        "/hall/auth/subscribe-register",
        f.input,
      );
      expect(registration.status).toBe(201);
      const first = registration.data;
      expect(await registerSubscription(f.c, f.input)).toEqual(first);
      const row = await f
        .db("hall_subscription_signup")
        .where({ id: f.input.key })
        .first();
      expect(row.status).toBe("ready");
      expect(await f.db("seller").where({ email: f.input.email })).toHaveLength(
        1,
      );
      expect(await locationFeatures(f.db, row.vendor_id, "sandbox")).toEqual(
        [],
      );
      expect(await locationFeatures(f.db, row.vendor_id, "live")).toEqual([]);
      const actor = {
        actorType: "member",
        actorId: row.member_id,
        identityId: row.identity_id,
        mfaVerified: false,
      };
      const data = await readBilling(f.c, actor, "sandbox");
      expect(data.admin).toBe(false);
      expect(data.locations.map((v) => v.id)).toEqual([row.vendor_id]);
      expect(data.accounts.map((a) => a.id)).toEqual([first.account_id]);
      const login = await api.post("/auth/member/emailpass", {
        email: f.input.email,
        password: f.input.password,
      });
      expect(login.status).toBe(200);
      expect(login.data.token).toBeTruthy();
      await expect(
        registerSubscription(f.c, { ...f.input, key: randomUUID() }),
      ).rejects.toMatchObject({ message: "SIGNUP_ACCOUNT_EXISTS" });
      await expect(
        registerSubscription(f.c, {
          ...f.input,
          password: "incorrect-password",
        }),
      ).rejects.toMatchObject({ message: "SIGNUP_ACCOUNT_EXISTS" });
      await expect(
        manageBilling(f.c).run({
          throwOnError: true,
          input: {
            actor,
            data: {
              key: randomUUID(),
              mode: "sandbox",
              reason: "Owner cross-scope attempt",
              command: { action: "self_enroll", vendor_id: f.vendorId },
            },
          },
        }),
      ).rejects.toMatchObject({ message: "STAFF_PERMISSION_REQUIRED" });
      const duplicate = await api.post(
        "/hall/auth/subscribe-register",
        { ...f.input, key: randomUUID() },
        { validateStatus: () => true },
      );
      expect(duplicate.status).toBe(409);
      expect(duplicate.data.message).toBe("SIGNUP_ACCOUNT_EXISTS");
      const stored = JSON.stringify([
        await f.db("hall_subscription_signup"),
        await f.db("workflow_execution"),
        await f.db("hall_access_audit"),
      ]);
      expect(stored).not.toContain(f.input.password);
      expect(
        (
          await f
            .db("hall_venue_profile")
            .where({ venue_id: row.venue_id })
            .first()
        ).ordering_open,
      ).toBe(false);
    });
    it("requires webhook readiness and a published paid plan before creating accounts", async () => {
      const f = await signupFixture();
      await expect(
        registerSubscription(f.c, { ...f.input, plan_code: "groups" }),
      ).rejects.toMatchObject({ message: "BILLING_PLAN_UNAVAILABLE" });
      await f
        .db("hall_stripe_billing_configuration")
        .update({ webhook_fingerprint: null, webhook_ciphertext: null });
      await expect(registerSubscription(f.c, f.input)).rejects.toMatchObject({
        message: "BILLING_CHECKOUT_UNAVAILABLE",
      });
      expect(await f.db("hall_subscription_signup")).toHaveLength(0);
    });
    it("enforces Menu-only reporting restrictions on vendor and venue requests, and blocks editing after expiry", async () => {
      const f = await signupFixture();
      await registerSubscription(f.c, f.input);
      const row = await f.db("hall_subscription_signup").first();
      await f
        .db("hall_billing_account")
        .where({ vendor_id: row.vendor_id, mode: "sandbox" })
        .update({
          status: "active",
          price_id: "hbp_sandbox_menu_month",
          paid_until: new Date(Date.now() + 86400000),
        });
      const actor = {
        actorType: "member",
        actorId: row.member_id,
        mfaVerified: false,
      };
      const req: any = {
        scope: f.c,
        auth_context: { actor_type: "member", actor_id: row.member_id },
        query: { venue_id: row.venue_id, date: "2026-10-22" },
      };
      for (const vendor of [undefined, row.vendor_id]) {
        req.query.vendor_id = vendor;
        await expect(analyticsRoute(req, {} as any)).rejects.toMatchObject({
          message: "SUBSCRIPTION_FEATURE_REQUIRED",
        });
      }
      const login = await api.post("/auth/member/emailpass", {
        email: f.input.email,
        password: f.input.password,
      });
      const denied = await api.get(
        `/hall/operations/analytics?venue_id=${row.venue_id}&date=2026-10-22`,
        {
          headers: { Authorization: `Bearer ${login.data.token}` },
          validateStatus: () => true,
        },
      );
      expect(denied.status).toBe(409);
      expect(denied.data.message).toBe("SUBSCRIPTION_FEATURE_REQUIRED");
      const edit = () =>
        manageMenu(f.c).run({
          throwOnError: true,
          input: {
            ...actor,
            data: {
              key: randomUUID(),
              venue_id: row.venue_id,
              vendor_id: row.vendor_id,
              reason: "Owner creates category",
              command: {
                type: "category",
                name: "Mains",
                name_ar: "أطباق",
                active: true,
                position: 0,
              },
            },
          },
        });
      await edit();
      await f
        .db("hall_billing_account")
        .where({ vendor_id: row.vendor_id, mode: "sandbox" })
        .update({ paid_until: new Date(Date.now() - 1000) });
      await expect(edit()).rejects.toMatchObject({
        message: "SUBSCRIPTION_FEATURE_REQUIRED",
      });
      expect(await locationFeatures(f.db, row.vendor_id)).toEqual([]);
    });
    it("lets existing owners enroll only their location using their authenticated email", async () => {
      const f = await fixture();
      await f.db("seller").insert({
        id: "seller_fixture",
        name: "Test",
        handle: "enroll-test",
        email: "seller@example.com",
        currency_code: "aed",
        status: "open",
      });
      await f.db("hall_assignment").where({ actor_id: f.user.id }).update({
        role: "vendor_admin",
        venue_id: f.venueId,
        vendor_id: f.vendorId,
      });
      const first = await f.run({
        action: "self_enroll",
        vendor_id: f.vendorId,
      });
      const second = await f.run({
        action: "self_enroll",
        vendor_id: f.vendorId,
      });
      expect(first.result).toEqual(second.result);
      expect((await f.account()).email).toBe(f.user.email);
    });
    it("denies anonymous, non-MFA, venue-only and cross-location billing administration", async () => {
      const f = await fixture();
      expect(
        (
          await api.get("/hall/operations/billing", {
            validateStatus: () => true,
          })
        ).status,
      ).toBe(401);
      await expect(
        manageBilling(f.c).run({
          throwOnError: true,
          input: {
            actor: { ...f.actor, mfaVerified: false },
            data: {
              key: randomUUID(),
              mode: "sandbox",
              reason: "attempt",
              command: {
                action: "enroll",
                vendor_id: f.vendorId,
                email: "test@example.com",
              },
            },
          },
        }),
      ).rejects.toMatchObject({ message: "STAFF_PERMISSION_REQUIRED" });
      await f.enroll();
      const a = await f.account();
      await f
        .db("hall_assignment")
        .where({ actor_id: f.user.id })
        .update({ role: "venue_admin", venue_id: f.venueId });
      await expect(
        f.run({ action: "portal", account_id: a.id }),
      ).rejects.toMatchObject({ message: "STAFF_PERMISSION_REQUIRED" });
      expect(
        (await readBilling(f.c, f.actor, "sandbox")).accounts,
      ).toHaveLength(0);
      expect(f.mock.api.customers.create).not.toHaveBeenCalled();
    });
    it("allows an owner to manage only their assigned restaurant", async () => {
      const f = await fixture();
      await f.enroll();
      const own = await f.account();
      await f.db("seller").insert({
        id: "seller_fixture",
        name: "Test",
        handle: "billing-test",
        email: "seller@example.com",
        currency_code: "aed",
        status: "open",
      });
      const other = `vendor_${randomUUID()}`;
      await f.db("hall_vendor").insert({
        id: other,
        venue_id: f.venueId,
        seller_id: "seller_other",
      });
      const otherResult = await f.run({
        action: "enroll",
        vendor_id: other,
        email: "other@example.com",
      });
      await f.db("hall_assignment").where({ actor_id: f.user.id }).update({
        role: "vendor_admin",
        venue_id: f.venueId,
        vendor_id: f.vendorId,
      });
      expect(
        (await readBilling(f.c, f.actor, "sandbox")).accounts.map((a) => a.id),
      ).toEqual([own.id]);
      await f.run({ action: "portal", account_id: own.id });
      await expect(
        f.run({
          action: "portal",
          account_id: (otherResult.result as any).account_id,
        }),
      ).rejects.toMatchObject({ message: "STAFF_PERMISSION_REQUIRED" });
      await expect(
        f.run({ action: "publish", plan_code: "service" }),
      ).rejects.toMatchObject({ message: "STAFF_PERMISSION_REQUIRED" });
    });
    it("enrolls explicitly and creates exactly one 14-day trial under concurrent retries", async () => {
      const f = await fixture();
      expect(await locationFeatures(f.db, f.vendorId)).toContain("ordering");
      await f.enroll();
      const a = await f.account();
      expect(await locationFeatures(f.db, f.vendorId)).toEqual([]);
      const command = {
          action: "trial",
          account_id: a.id,
          price_id: "hbp_sandbox_service_month",
        },
        key = randomUUID();
      await Promise.all([f.run(command, { key }), f.run(command, { key })]);
      expect(f.mock.subscriptions).toHaveLength(1);
      expect(f.mock.api.subscriptions.create).toHaveBeenCalledTimes(1);
      expect(
        f.mock.subscriptions[0].trial_end - f.mock.subscriptions[0].trial_start,
      ).toBe(14 * 86400);
      expect(
        f.mock.subscriptions[0].trial_settings.end_behavior
          .missing_payment_method,
      ).toBe("pause");
      expect(await locationFeatures(f.db, f.vendorId)).toEqual([
        "menu",
        "ordering",
        "reporting",
      ]);
      expect(await locationFeatures(f.db, f.vendorId, "live")).toContain(
        "ordering",
      );
      await expect(f.run(command)).rejects.toMatchObject({
        message: "BILLING_TRIAL_ALREADY_USED",
      });
      await expect(
        f.run(command, { key, reason: "changed details" }),
      ).rejects.toMatchObject({ message: "BILLING_RETRY_CHANGED" });
      const stored = JSON.stringify([
        await f.db("hall_billing_command"),
        await f.db("workflow_execution"),
      ]);
      expect(stored).not.toContain(f.password);
    });
    it("recovers a trial created by Stripe when the response is lost", async () => {
      const f = await fixture();
      await f.enroll();
      const a = await f.account();
      const original = f.mock.api.subscriptions.create;
      let lost = true;
      f.mock.api.subscriptions.create = async (...args: any[]) => {
        const value = await original(...args);
        if (lost) {
          lost = false;
          throw new Error("connection reset");
        }
        return value;
      };
      const key = randomUUID(),
        command = {
          action: "trial",
          account_id: a.id,
          price_id: "hbp_sandbox_service_month",
        };
      await expect(f.run(command, { key })).rejects.toMatchObject({
        message: "BILLING_OPERATION_PENDING",
      });
      await f.run(command, { key });
      expect(f.mock.subscriptions).toHaveLength(1);
      expect((await f.account()).trial_started_at).toBeTruthy();
    });
    it("requires payment confirmation and applies a stable seven-day renewal grace", async () => {
      const f = await fixture();
      let a = await f.trial(),
        sub = f.mock.subscriptions[0],
        now = Date.now();
      sub.status = "active";
      sub.latest_invoice = { status: "open", created: Math.floor(now / 1000) };
      a = await syncBillingAccount(f.db, f.mock.api, a);
      expect(billingEntitlements(a, { features: ["menu"] })).toEqual([]);
      sub.latest_invoice.status = "paid";
      a = await syncBillingAccount(f.db, f.mock.api, a);
      expect(billingEntitlements(a, { features: ["menu"] })).toEqual(["menu"]);
      sub.status = "past_due";
      sub.latest_invoice = { status: "open", created: Math.floor(now / 1000) };
      a = await syncBillingAccount(f.db, f.mock.api, a);
      const first = new Date(a.past_due_since).getTime();
      sub.latest_invoice.created += 86400;
      a = await syncBillingAccount(f.db, f.mock.api, a);
      expect(new Date(a.past_due_since).getTime()).toBe(first);
      expect(
        billingEntitlements(a, { features: ["menu"] }, first + 6 * 86400000),
      ).toEqual(["menu"]);
      expect(
        billingEntitlements(a, { features: ["menu"] }, first + 7 * 86400000),
      ).toEqual([]);
      sub.status = "paused";
      a = await syncBillingAccount(f.db, f.mock.api, a);
      expect(billingEntitlements(a, { features: ["menu"] })).toEqual([]);
    });
    it("keeps existing price/feature snapshots when administrators change plan prices", async () => {
      const f = await fixture();
      const a = await f.trial();
      await f.run({
        action: "plan",
        code: "service",
        expected_version: 1,
        name: "Service plus",
        name_ar: "خدمة",
        description: "Updated",
        description_ar: "جديد",
        features: ["menu", "ordering"],
        published: true,
        monthly: 39900,
        annual: 399000,
      });
      expect(
        (await f.db("hall_billing_price").where({ id: a.price_id }).first())
          .current,
      ).toBe(false);
      const current = await f
        .db("hall_billing_price")
        .where({
          plan_code: "service",
          mode: "sandbox",
          interval: "month",
          current: true,
        })
        .first();
      expect(current.amount).toBe(39900);
      expect(await locationFeatures(f.db, f.vendorId)).toContain("reporting");
      expect(
        (await billingCatalog(f.c, "sandbox")).plans.find(
          (p) => p.code === "service",
        )?.prices[0].amount,
      ).toBeGreaterThanOrEqual(39900);
    });
    it("reuses Checkout, rejects invalid coupons, and never grants access from a Checkout URL", async () => {
      const f = await fixture();
      await f.enroll();
      const a = await f.account();
      await expect(
        f.run({
          action: "checkout",
          account_id: a.id,
          price_id: "hbp_sandbox_menu_month",
          promotion_code: "UNKNOWN",
        }),
      ).rejects.toMatchObject({ message: "BILLING_COUPON_UNAVAILABLE" });
      const command = {
        action: "checkout",
        account_id: a.id,
        price_id: "hbp_sandbox_menu_month",
        promotion_code: "",
      };
      const first = await f.run(command);
      expect(first.result).toMatchObject({
        url: "https://checkout.stripe.com/c/pay/fixture",
      });
      await f.run(command);
      expect(f.mock.sessions).toHaveLength(1);
      expect(await locationFeatures(f.db, f.vendorId)).toEqual([]);
      expect(f.mock.sessions[0].line_items).toEqual([
        { price: "price_0", quantity: 1 },
      ]);
      expect(f.mock.sessions[0].allow_promotion_codes).toBeUndefined();
      expect(f.mock.sessions[0].adaptive_pricing).toEqual({ enabled: false });
      const back = new URL(f.mock.sessions[0].success_url);
      expect(back.pathname).toBe("/subscribe");
      expect(back.searchParams.get("account")).toBe(a.id);
      expect(back.searchParams.get("checkout")).toBe("returned");
      expect(back.searchParams.get("mode")).toBe("sandbox");
      await f.run({ ...command, price_id: "hbp_sandbox_service_year" });
      expect(f.mock.sessions[0].status).toBe("expired");
      expect(f.mock.sessions).toHaveLength(2);
    });
    it("expires outstanding Checkout before a trial and safely reuses Checkout after cancellation", async () => {
      const f = await fixture();
      await f.enroll();
      const a = await f.account();
      const checkout = {
        action: "checkout",
        account_id: a.id,
        price_id: "hbp_sandbox_service_month",
        promotion_code: "",
      };
      await f.run(checkout);
      await f.run({
        action: "trial",
        account_id: a.id,
        price_id: "hbp_sandbox_service_month",
      });
      expect(f.mock.sessions[0].status).toBe("expired");
      const sub = f.mock.subscriptions[0];
      sub.status = "active";
      await syncBillingAccount(f.db, f.mock.api, await f.account());
      f.mock.sessions[0].status = "complete";
      f.mock.sessions[0].subscription = sub.id;
      sub.status = "canceled";
      await f.run(checkout);
      await f.run(checkout);
      expect(f.mock.sessions).toHaveLength(2);
      expect(f.mock.sessions[1].status).toBe("open");
      expect(await locationFeatures(f.db, f.vendorId)).toEqual([]);
    });
    it("does not transfer paid access from a canceled subscription to an unpaid new one", async () => {
      const f = await fixture();
      let a = await f.trial();
      const first = f.mock.subscriptions[0];
      first.status = "active";
      a = await syncBillingAccount(f.db, f.mock.api, a);
      expect(a.paid_until).toBeTruthy();
      first.status = "canceled";
      f.mock.subscriptions.push({
        ...first,
        id: "sub_unpaid_new",
        status: "active",
        trial_start: null,
        trial_end: null,
        latest_invoice: {
          status: "open",
          created: Math.floor(Date.now() / 1000),
        },
      });
      a = await syncBillingAccount(f.db, f.mock.api, a);
      expect(a.paid_until).toBeNull();
      expect(billingEntitlements(a, { features: ["menu"] })).toEqual([]);
    });
    it("allows a paused trial to be canceled without charging", async () => {
      const f = await fixture();
      const a = await f.trial();
      f.mock.subscriptions[0].status = "paused";
      await f.run({ action: "cancel", account_id: a.id });
      expect((await f.account()).status).toBe("canceled");
      expect(await locationFeatures(f.db, f.vendorId)).toEqual([]);
    });
    async function discountFixture() {
      const f = await fixture();
      await f.run({
        action: "offer",
        code: "TRAYZA75",
        title: "75% off",
        title_ar: "خصم 75%",
        kind: "percent",
        value: 75,
        duration: "forever",
        months: null,
        plan_codes: ["menu", "service"],
        starts_at: new Date(Date.now() - 60000).toISOString(),
        ends_at: new Date(Date.now() + 86400000).toISOString(),
        max_redemptions: 100,
        first_purchase: false,
        published: true,
      });
      return f;
    }
    it("quotes all discounted prices on the server and carries the exact offer through Checkout and return URLs", async () => {
      const f = await discountFixture();
      for (const [plan, interval, total] of [
        ["menu", "month", 2475],
        ["menu", "year", 24750],
        ["service", "month", 7475],
        ["service", "year", 74750],
      ] as const) {
        const { data } = await api.post("/hall/auth/billing-quote", {
          plan_code: plan,
          interval,
        });
        expect(data).toMatchObject({
          total,
          currency: "aed",
          offer: { code: "TRAYZA75", duration: "forever" },
        });
      }
      const { quote } = await subscriptionQuote(f.c, {
        plan_code: "service",
        interval: "month",
      });
      await f.enroll();
      const a = await f.account();
      const command = {
        action: "checkout",
        account_id: a.id,
        price_id: quote.price_id,
        promotion_code: "trayza75",
        quote_id: quote.id,
      };
      const key = randomUUID();
      await f.run(command, { key });
      await f.run(command, { key });
      expect(f.mock.sessions).toHaveLength(1);
      expect(f.mock.sessions[0].discounts).toEqual([
        { promotion_code: f.mock.promotions[0].id },
      ]);
      expect(
        new URL(f.mock.sessions[0].cancel_url).searchParams.get("promotion"),
      ).toBe("TRAYZA75");
      expect(f.mock.sessions[0].metadata.trayza_quote).toBe(quote.id);
      expect(await locationFeatures(f.db, f.vendorId)).toEqual([]);
      f.mock.promotions[0].active = false;
      await expect(f.run(command, { key })).rejects.toMatchObject({
        message: "BILLING_COUPON_UNAVAILABLE",
      });
    });
    it("rejects client monetary fields, cross-mode selections, stale quotes and provider-disabled or exhausted offers", async () => {
      const f = await discountFixture();
      const selection = {
        plan_code: "service",
        interval: "month",
        promotion_code: "TRAYZA75",
      };
      for (const extra of [
        { amount: 1 },
        { discount: 29900 },
        { mode: "live" },
        { account_id: "someone_else" },
        { total: 0 },
      ]) {
        const r = await api
          .post("/hall/auth/billing-quote", { ...selection, ...extra })
          .catch((e) => e.response);
        expect(r.status).toBe(400);
      }
      const { quote } = await subscriptionQuote(f.c, selection);
      await f.enroll();
      const a = await f.account();
      await expect(
        f.run({
          action: "checkout",
          account_id: a.id,
          price_id: quote.price_id,
          promotion_code: "TRAYZA75",
          quote_id: "0".repeat(64),
        }),
      ).rejects.toMatchObject({ message: "BILLING_QUOTE_CHANGED" });
      expect(f.mock.sessions).toHaveLength(0);
      f.mock.promotions[0].active = false;
      await expect(subscriptionQuote(f.c, selection)).rejects.toMatchObject({
        message: "BILLING_COUPON_UNAVAILABLE",
      });
      f.mock.promotions[0].active = true;
      f.mock.promotions[0].times_redeemed = 100;
      await expect(subscriptionQuote(f.c, selection)).rejects.toMatchObject({
        message: "BILLING_COUPON_UNAVAILABLE",
      });
      f.mock.promotions[0].times_redeemed = 0;
      f.mock.api.invoices.createPreview.mockRejectedValueOnce({
        type: "StripeConnectionError",
      });
      await expect(
        subscriptionQuote(f.c, { plan_code: "service", interval: "month" }),
      ).rejects.toMatchObject({ message: "BILLING_QUOTE_UNAVAILABLE" });
      await f
        .db("hall_billing_offer")
        .where({ code: "TRAYZA75" })
        .update({ ends_at: new Date(Date.now() - 1000) });
      await expect(subscriptionQuote(f.c, selection)).rejects.toMatchObject({
        message: "BILLING_COUPON_UNAVAILABLE",
      });
    });
    it("rejects first-purchase offers for returning customers and rejects invalid signup quotes before provisioning", async () => {
      const f = await signupFixture();
      await expect(
        registerSubscription(f.c, { ...f.input, quote_id: "0".repeat(64) }),
      ).rejects.toMatchObject({ message: "BILLING_QUOTE_CHANGED" });
      expect(
        await f
          .db("hall_subscription_signup")
          .where({ email: f.input.email })
          .first(),
      ).toBeUndefined();
      await f.run({
        action: "offer",
        code: "FIRST",
        title: "First purchase",
        title_ar: "الشراء الأول",
        kind: "percent",
        value: 75,
        duration: "forever",
        months: null,
        plan_codes: ["service"],
        starts_at: new Date(Date.now() - 1000).toISOString(),
        ends_at: new Date(Date.now() + 86400000).toISOString(),
        max_redemptions: 10,
        first_purchase: true,
        published: true,
      });
      f.mock.subscriptions.push({ customer: "cus_returning" });
      await expect(
        subscriptionQuote(
          f.c,
          { plan_code: "service", interval: "month", promotion_code: "FIRST" },
          "sandbox",
          "cus_returning",
        ),
      ).rejects.toMatchObject({ message: "BILLING_COUPON_UNAVAILABLE" });
      await expect(
        subscriptionQuote(f.c, {
          plan_code: "menu",
          interval: "month",
          promotion_code: "FIRST",
        }),
      ).rejects.toMatchObject({ message: "BILLING_COUPON_UNAVAILABLE" });
    });
    it("creates plan-restricted coupons, applies them on Checkout and disables future redemption", async () => {
      const f = await fixture();
      const now = Date.now();
      const offer = {
        action: "offer",
        code: "WELCOME",
        title: "Welcome",
        title_ar: "مرحباً",
        kind: "percent",
        value: 20,
        duration: "repeating",
        months: 3,
        plan_codes: ["service"],
        starts_at: new Date(now - 60000).toISOString(),
        ends_at: new Date(now + 86400000).toISOString(),
        max_redemptions: 10,
        first_purchase: true,
        published: true,
      };
      const result = await f.run(offer);
      await f.enroll();
      const a = await f.account();
      await expect(
        f.run({
          action: "checkout",
          account_id: a.id,
          price_id: "hbp_sandbox_menu_month",
          promotion_code: "WELCOME",
        }),
      ).rejects.toMatchObject({ message: "BILLING_COUPON_UNAVAILABLE" });
      await f.run({
        action: "checkout",
        account_id: a.id,
        price_id: "hbp_sandbox_service_month",
        promotion_code: "WELCOME",
      });
      expect(f.mock.sessions[0].discounts).toHaveLength(1);
      expect(f.mock.api.coupons.create.mock.calls[0][0]).toMatchObject({
        percent_off: 20,
        duration_in_months: 3,
        applies_to: { products: ["prod_trayza_sandbox_service"] },
      });
      await f.run({
        action: "disable_offer",
        offer_id: (result.result as any).offer_id,
      });
      expect((await billingCatalog(f.c)).offers).toHaveLength(0);
    });
    it("schedules downgrades at renewal, cancels at period end and resumes without losing paid access", async () => {
      const f = await fixture();
      let a = await f.trial();
      const sub = f.mock.subscriptions[0];
      sub.status = "active";
      a = await syncBillingAccount(f.db, f.mock.api, a);
      await f.run({
        action: "change",
        account_id: a.id,
        price_id: "hbp_sandbox_menu_month",
      });
      expect(f.mock.schedules[0].phases[1].start_date).toBe(
        sub.items.data[0].current_period_end,
      );
      expect(f.mock.schedules[0].proration_behavior).toBe("none");
      await f.run({ action: "cancel", account_id: a.id });
      expect(sub.schedule).toBeNull();
      expect(sub.cancel_at_period_end).toBe(true);
      expect(await locationFeatures(f.db, f.vendorId)).toContain("ordering");
      await f.run({ action: "resume", account_id: a.id });
      expect(sub.cancel_at_period_end).toBe(false);
      await f.run({
        action: "change",
        account_id: a.id,
        price_id: "hbp_sandbox_service_year",
      });
      // Annual is cheaper monthly, so it too changes at renewal.
      expect(f.mock.schedules).toHaveLength(2);
    });
    it("uses Stripe confirmation and immediate proration for upgrades", async () => {
      const f = await fixture();
      await f.enroll();
      const a = await f.account();
      await f.run({
        action: "trial",
        account_id: a.id,
        price_id: "hbp_sandbox_menu_month",
      });
      const result = await f.run({
        action: "change",
        account_id: a.id,
        price_id: "hbp_sandbox_service_month",
      });
      expect(result.result).toMatchObject({
        url: "https://billing.stripe.com/p/session/fixture",
      });
      expect(
        f.mock.api.billingPortal.configurations.create.mock.calls[0][0].features
          .subscription_update.proration_behavior,
      ).toBe("always_invoice");
      expect(await locationFeatures(f.db, f.vendorId)).toEqual(["menu"]);
    });
    it("verifies webhook signatures/mode, deduplicates events and ignores stale event state", async () => {
      const f = await fixture();
      const a = await f.trial(),
        secret = `whsec_${randomBytes(24).toString("hex")}`;
      await f.db("hall_stripe_billing_configuration").insert({
        id: "stripe_sandbox",
        version: 1,
        webhook_ciphertext: encryptPaymentSecret(
          secret,
          "stripe_sandbox:webhook",
        ),
        webhook_fingerprint: secretFingerprint(secret),
      });
      const event = {
        id: `evt_${randomUUID()}`,
        object: "event",
        livemode: false,
        type: "customer.subscription.updated",
        data: {
          object: {
            object: "subscription",
            id: a.stripe_subscription_id,
            customer: a.stripe_customer_id,
            status: "canceled",
          },
        },
      };
      const receive = (
        raw: string,
        signature = Stripe.webhooks.generateTestHeaderString({
          payload: raw,
          secret,
        }),
      ) =>
        receiveBillingEvent(f.c).run({
          throwOnError: true,
          input: { mode: "sandbox", raw, signature },
        });
      await expect(receive(JSON.stringify(event), "bad")).rejects.toMatchObject(
        { message: "BILLING_SIGNATURE_INVALID" },
      );
      await expect(
        receive(JSON.stringify({ ...event, livemode: true })),
      ).rejects.toMatchObject({ message: "BILLING_MODE_MISMATCH" });
      await receive(JSON.stringify(event));
      await receive(JSON.stringify(event));
      expect(
        (
          await api.post(
            "/hall/billing/webhooks/sandbox",
            JSON.stringify(event),
            {
              headers: {
                "Content-Type": "application/json",
                "stripe-signature": Stripe.webhooks.generateTestHeaderString({
                  payload: JSON.stringify(event),
                  secret,
                }),
              },
              validateStatus: () => true,
            },
          )
        ).status,
      ).toBe(200);
      expect(await f.db("hall_billing_event")).toHaveLength(1);
      await expect(
        receive(JSON.stringify({ ...event, type: "invoice.paid" })),
      ).rejects.toMatchObject({ message: "BILLING_EVENT_COLLISION" });
      await reconcileBilling(f.c).run({ input: {}, throwOnError: true });
      expect((await f.account()).status).toBe("trialing");
      expect((await f.db("hall_billing_event").first()).status).toBe(
        "processed",
      );
      expect(JSON.stringify(await f.db("hall_billing_event"))).not.toContain(
        secret,
      );
    });
    it("stops automatic retries before Stripe idempotency expires and permits an audited manual resolution", async () => {
      const f = await fixture();
      await f.enroll();
      const a = await f.account();
      f.mock.api.customers.create.mockRejectedValue(new Error("offline"));
      const key = randomUUID();
      await expect(
        f.run({ action: "sync", account_id: a.id }, { key }),
      ).rejects.toMatchObject({ message: "BILLING_OPERATION_PENDING" });
      await f
        .db("hall_billing_command")
        .where({ id: key })
        .update({ created_at: new Date(Date.now() - 24 * 3600000) });
      await expect(runBillingCommand(f.c, key)).rejects.toMatchObject({
        message: "BILLING_REVIEW_REQUIRED",
      });
      await f.run({
        action: "resolve_review",
        command_id: key,
        provider_checked: true,
      });
      expect(
        (await f.db("hall_billing_command").where({ id: key }).first())
          .error_code,
      ).toBe("BILLING_REVIEW_RESOLVED");
    });
  },
});
