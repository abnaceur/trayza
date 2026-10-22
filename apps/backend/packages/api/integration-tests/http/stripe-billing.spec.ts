import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { Modules } from "@medusajs/framework/utils";
import { randomBytes, randomUUID } from "node:crypto";
import { accessDb } from "../../src/lib/staff-session";
import { manageStripeBillingConfiguration } from "../../src/workflows/stripe-billing-configuration";
import {
  readStripeBillingSettings,
  resolveStripeBillingSecret,
} from "../../src/lib/payments/stripe-billing";
import { GET, POST } from "../../src/api/hall/operations/stripe-billing/route";

jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    const fixture = async () => {
      const c = getContainer(),
        db = accessDb(c);
      const email = `billing-${randomUUID()}@hall.example`,
        password = randomBytes(24).toString("hex");
      const user = await c.resolve(Modules.USER).createUsers({ email });
      const auth = c.resolve(Modules.AUTH);
      const registration = await auth.register("emailpass", {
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
      const authContext = {
        actor_type: "user",
        actor_id: user.id,
        auth_identity_id: identityId,
        app_metadata: { hall_mfa: true },
      };
      const secret = `sk_test_${randomBytes(32).toString("hex")}`;
      const webhook = `whsec_${randomBytes(24).toString("hex")}`;
      const data = {
        mode: "sandbox" as const,
        key: randomUUID(),
        expected_version: 0,
        password,
        reason: "Sandbox credential setup",
        command: {
          action: "save" as const,
          key_id: "mk_fixture",
          secret,
          webhook_secret: webhook,
        },
      };
      const input = {
        actorType: "user",
        actorId: user.id,
        identityId,
        mfaVerified: true,
        data,
      };
      const run = (patch: Record<string, unknown> = {}) =>
        manageStripeBillingConfiguration(c).run({
          throwOnError: true,
          input: { ...input, data: { ...data, ...patch } as any },
        });
      return {
        c,
        db,
        email,
        password,
        user,
        authContext,
        secret,
        webhook,
        data,
        input,
        run,
      };
    };

    it("denies anonymous requests, platform accounts without MFA, revoked roles, and venue-only roles", async () => {
      const f = await fixture();
      const path = "/hall/operations/stripe-billing";
      expect((await api.get(path, { validateStatus: () => true })).status).toBe(
        401,
      );
      expect(
        (await api.post(path, f.data, { validateStatus: () => true })).status,
      ).toBe(401);
      const login = (
        await api.post("/auth/user/emailpass", {
          email: f.email,
          password: f.password,
        })
      ).data;
      const headers = { authorization: `Bearer ${login.token}` };
      expect(
        (await api.get(path, { headers, validateStatus: () => true })).status,
      ).toBe(403);
      expect(
        (await api.post(path, f.data, { headers, validateStatus: () => true }))
          .status,
      ).toBe(403);
      await expect(
        manageStripeBillingConfiguration(f.c).run({
          throwOnError: true,
          input: { ...f.input, mfaVerified: false },
        }),
      ).rejects.toMatchObject({ message: "STAFF_PERMISSION_REQUIRED" });
      const venueId = `hall_${randomUUID()}`;
      await f
        .db("hall_venue")
        .insert({ id: venueId, name: "Billing access fixture" });
      await f
        .db("hall_assignment")
        .where({ actor_id: f.user.id })
        .update({ role: "venue_admin", venue_id: venueId });
      await expect(f.run()).rejects.toMatchObject({
        message: "STAFF_PERMISSION_REQUIRED",
      });
      await f
        .db("hall_assignment")
        .where({ actor_id: f.user.id })
        .update({
          role: "platform_admin",
          venue_id: null,
          revoked_at: new Date(),
        });
      await expect(f.run()).rejects.toMatchObject({
        message: "STAFF_PERMISSION_REQUIRED",
      });
    });

    it("encrypts both secrets, returns only safe status, and leaves plaintext out of audit and workflow storage", async () => {
      const f = await fixture();
      let result: any;
      const response = {
        setHeader: jest.fn(),
        json: (value: unknown) => {
          result = value;
        },
      };
      await POST(
        {
          scope: f.c,
          auth_context: f.authContext,
          validatedBody: f.data,
        } as any,
        response as any,
      );
      expect(result).toEqual({ version: 1 });
      await GET(
        { scope: f.c, auth_context: f.authContext } as any,
        response as any,
      );
      expect(result).toMatchObject({
        mode: "sandbox",
        version: 1,
        key_id: "mk_fixture",
        secret_configured: true,
        webhook_configured: true,
      });
      expect(response.setHeader).toHaveBeenCalledWith(
        "Cache-Control",
        "no-store",
      );
      expect(Object.keys(result).sort()).toEqual(
        [
          "mode",
          "version",
          "key_id",
          "secret_configured",
          "webhook_configured",
          "storage_ready",
          "updated_at",
        ].sort(),
      );
      expect(await resolveStripeBillingSecret(f.c)).toBe(f.secret);
      expect(await resolveStripeBillingSecret(f.c, "webhook")).toBe(f.webhook);
      const stored = JSON.stringify([
        await f.db("hall_stripe_billing_configuration").select(),
        await f.db("hall_stripe_billing_command").select(),
        await f.db("workflow_execution").select(),
      ]);
      for (const value of [f.secret, f.webhook, f.password])
        expect(stored).not.toContain(value);
      // Encryption binds each value to its field, preventing ciphertext swapping.
      const row = await f.db("hall_stripe_billing_configuration").first();
      await f.db("hall_stripe_billing_configuration").update({
        secret_ciphertext: row.webhook_ciphertext,
        secret_fingerprint: row.webhook_fingerprint,
      });
      await expect(resolveStripeBillingSecret(f.c)).rejects.toThrow();
    });

    it("deduplicates concurrent retries and rejects stale updates or changed retry payloads", async () => {
      const f = await fixture();
      const results = await Promise.all([f.run(), f.run()]);
      expect(results.map((r) => r.result.version)).toEqual([1, 1]);
      expect(await f.db("hall_stripe_billing_command").select()).toHaveLength(
        1,
      );
      await expect(
        f.run({ reason: "Changed retry reason" }),
      ).rejects.toMatchObject({ message: "STRIPE_CONFIGURATION_CHANGED" });
      await expect(f.run({ key: randomUUID() })).rejects.toMatchObject({
        message: "STRIPE_CONFIGURATION_CHANGED",
      });
      const outcomes = await Promise.allSettled([
        f.run({ key: randomUUID(), expected_version: 1 }),
        f.run({ key: randomUUID(), expected_version: 1 }),
      ]);
      expect(outcomes.filter((r) => r.status === "fulfilled")).toHaveLength(1);
      expect((await readStripeBillingSettings(f.c)).version).toBe(2);
    });

    it("preserves omitted secrets, rotates credentials, and removes credentials without an environment fallback", async () => {
      const f = await fixture();
      await f.run();
      await f.run({
        key: randomUUID(),
        expected_version: 1,
        command: { action: "save", key_id: "mk_fixture" },
      });
      expect(await resolveStripeBillingSecret(f.c)).toBe(f.secret);
      await expect(
        f.run({
          key: randomUUID(),
          expected_version: 2,
          command: { action: "save", key_id: "mk_changed" },
        }),
      ).rejects.toMatchObject({ message: "REPLACEMENT_SECRET_REQUIRED" });
      const replacement = `rk_test_${randomBytes(32).toString("hex")}`;
      await f.run({
        key: randomUUID(),
        expected_version: 2,
        command: { action: "save", key_id: "mk_changed", secret: replacement },
      });
      expect(await resolveStripeBillingSecret(f.c)).toBe(replacement);
      expect(await resolveStripeBillingSecret(f.c, "webhook")).toBe(f.webhook);
      await f.run({
        key: randomUUID(),
        expected_version: 3,
        command: { action: "clear" },
      });
      expect(await readStripeBillingSettings(f.c)).toMatchObject({
        version: 4,
        secret_configured: false,
        webhook_configured: false,
        key_id: "",
      });
      await expect(resolveStripeBillingSecret(f.c)).rejects.toMatchObject({
        message: "PAYMENT_CREDENTIAL_MISSING",
      });
    });

    it("isolates live and sandbox credentials and prevents clearing active billing", async () => {
      const f = await fixture();
      await f.run();
      const live = `sk_live_${randomBytes(32).toString("hex")}`;
      await f.run({
        key: randomUUID(),
        mode: "live",
        command: { action: "save", key_id: "mk_livefixture", secret: live },
      });
      expect(await resolveStripeBillingSecret(f.c, "api", "live")).toBe(live);
      expect(await resolveStripeBillingSecret(f.c)).toBe(f.secret);
      await f
        .db("hall_billing_account")
        .insert({
          id: "billing_active",
          venue_id: "test",
          vendor_id: "test",
          mode: "sandbox",
          email: "test@example.com",
          status: "active",
          stripe_subscription_id: "sub_fixture",
        });
      await expect(
        f.run({
          key: randomUUID(),
          expected_version: 1,
          command: { action: "clear" },
        }),
      ).rejects.toMatchObject({ message: "STRIPE_ACTIVE_SUBSCRIPTIONS" });
      expect(await resolveStripeBillingSecret(f.c)).toBe(f.secret);
    });

    it("requires password reauthentication, valid sandbox secrets and encryption storage", async () => {
      const f = await fixture();
      await expect(f.run({ password: "wrong-password" })).rejects.toMatchObject(
        { message: "STAFF_SESSION_REQUIRED" },
      );
      for (const secret of [
        "sk_live_" + "a".repeat(32),
        "pk_test_" + "a".repeat(32),
        "sk_test_short",
      ]) {
        await expect(
          f.run({ command: { ...f.data.command, secret } }),
        ).rejects.toMatchObject({ message: "INVALID_STRIPE_CONFIGURATION" });
      }
      await expect(
        f.run({ command: { action: "save", key_id: "" } }),
      ).rejects.toMatchObject({ message: "STRIPE_SECRET_REQUIRED" });
      const encryptionKey = process.env.HALL_PAYMENT_ENCRYPTION_KEY;
      try {
        delete process.env.HALL_PAYMENT_ENCRYPTION_KEY;
        expect((await readStripeBillingSettings(f.c)).storage_ready).toBe(
          false,
        );
        await expect(f.run()).rejects.toMatchObject({
          message: "PAYMENT_SECRET_STORAGE_UNAVAILABLE",
        });
        expect(
          await f.db("hall_stripe_billing_configuration").select(),
        ).toHaveLength(0);
        expect(await f.db("hall_stripe_billing_command").select()).toHaveLength(
          0,
        );
      } finally {
        process.env.HALL_PAYMENT_ENCRYPTION_KEY = encryptionKey;
      }
    });
  },
});
