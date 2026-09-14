import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";
import { MercurModules } from "@mercurjs/types";
import seed from "../../src/scripts/seed";

jest.setTimeout(180_000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    it("revokes existing vendor tokens immediately on role removal, deactivation and suspension", async () => {
      const container = getContainer();
      await seed({ container } as any);
      const query = container.resolve(ContainerRegistrationKeys.QUERY);
      const sellerService = container.resolve(MercurModules.SELLER) as any;
      const {
        data: [seller],
      } = await query.graph({
        entity: "seller",
        fields: ["id"],
        filters: { email: "ember@hall.example" },
      });
      const {
        data: [member],
      } = await query.graph({
        entity: "member",
        fields: ["id"],
        filters: { email: "ember@hall.example" },
      });
      const {
        data: [membership],
      } = await query.graph({
        entity: "seller_member",
        fields: ["id", "role_id"],
        filters: { member_id: member.id, seller_id: seller.id },
      });
      const login = await api.post("/auth/member/emailpass", {
        email: "ember@hall.example",
        password: process.env.HALL_DEMO_PASSWORD,
      });
      const headers = {
        authorization: `Bearer ${login.data.token}`,
        "x-seller-id": seller.id,
      };
      expect(
        (await api.get("/hall/staff/me", { headers })).data.user.email,
      ).toBe("ember@hall.example");
      const getOrders = () =>
        api.get("/vendor/orders", { headers, validateStatus: () => true });
      expect((await getOrders()).status).toBe(200);
      await sellerService.updateSellerMembers({
        id: membership.id,
        role_id: null,
      });
      const roleless = await getOrders();
      expect([400, 403]).toContain(roleless.status);
      expect(roleless.data.orders).toBeUndefined();
      await sellerService.updateSellerMembers({
        id: membership.id,
        role_id: membership.role_id,
      });
      expect((await getOrders()).status).toBe(200);
      await sellerService.updateMembers({ id: member.id, is_active: false });
      expect([400, 403]).toContain((await getOrders()).status);
      await sellerService.updateMembers({ id: member.id, is_active: true });
      expect((await getOrders()).status).toBe(200);
      await sellerService.updateSellers({ id: seller.id, status: "suspended" });
      expect([400, 403]).toContain((await getOrders()).status);
      await sellerService.updateSellers({ id: seller.id, status: "open" });
      expect((await getOrders()).status).toBe(200);
      // Accounting can read finance but cannot mutate menu prices or manage staff.
      await sellerService.updateSellerMembers({
        id: membership.id,
        role_id: "role_seller_accounting",
      });
      const {
        data: [product],
      } = await query.graph({
        entity: "product",
        fields: ["id"],
        filters: { handle: "ember-signature" },
      });
      const denied = await api.post(
        `/vendor/products/${product.id}`,
        { title: "Not authorized" },
        { headers, validateStatus: () => true },
      );
      expect([400, 403]).toContain(denied.status);
      await sellerService.updateSellerMembers({
        id: membership.id,
        role_id: membership.role_id,
      });
    });
    it("requires explicit current administrator roles and rejects stale token claims after revocation", async () => {
      const container = getContainer();
      const userService = container.resolve(Modules.USER);
      const auth = container.resolve(Modules.AUTH);
      const link = container.resolve(ContainerRegistrationKeys.LINK);
      const email = "access-test@hall.example";
      const user = await userService.createUsers({ email });
      const identity = await auth.register("emailpass", {
        body: { email, password: process.env.HALL_DEMO_PASSWORD! },
      });
      expect(identity.success).toBe(true);
      await auth.updateAuthIdentities({
        id: identity.authIdentity!.id,
        app_metadata: { user_id: user.id },
      });
      const login = await api.post("/auth/user/emailpass", {
        email,
        password: process.env.HALL_DEMO_PASSWORD,
      });
      let token = login.data.token;
      const read = () =>
        api.get("/admin/sellers", {
          headers: { authorization: `Bearer ${token}` },
          validateStatus: () => true,
        });
      const missing = await read();
      expect([400, 403]).toContain(missing.status);
      expect(missing.data.sellers).toBeUndefined();
      expect(
        (
          await api.get("/hall/staff/me", {
            headers: { authorization: `Bearer ${token}` },
            validateStatus: () => true,
          })
        ).status,
      ).toBe(401);
      const assignment = {
        [Modules.USER]: { user_id: user.id },
        [Modules.RBAC]: { rbac_role_id: "role_super_admin" },
      };
      await link.create(assignment);
      expect((await read()).status).toBe(200);
      expect(
        (
          await api.get("/hall/staff/me", {
            headers: { authorization: `Bearer ${token}` },
          })
        ).data.user.email,
      ).toBe(email);
      const elevated = await api.post("/auth/user/emailpass", {
        email,
        password: process.env.HALL_DEMO_PASSWORD,
      });
      token = elevated.data.token;
      await link.dismiss(assignment);
      expect([400, 403]).toContain((await read()).status);
    });

    it("requires the second factor, binds challenges to identity, and blocks actorless recovery-code minting", async () => {
      const { generateTotpCode } = require("@medusajs/auth/dist/utils/totp");
      const container = getContainer();
      const auth = container.resolve(Modules.AUTH);
      const users = container.resolve(Modules.USER);
      const link = container.resolve(ContainerRegistrationKeys.LINK);
      const email = "mfa-test@hall.example";
      const password = process.env.HALL_DEMO_PASSWORD!;
      const user = await users.createUsers({ email });
      const registration = await auth.register("emailpass", {
        body: { email, password },
      });
      await auth.updateAuthIdentities({
        id: registration.authIdentity!.id,
        app_metadata: { user_id: user.id },
      });
      await link.create({
        [Modules.USER]: { user_id: user.id },
        [Modules.RBAC]: { rbac_role_id: "role_super_admin" },
      });
      const login = () => api.post("/auth/user/emailpass", { email, password });
      const initial = await login();
      const oldHeaders = { authorization: `Bearer ${initial.data.token}` };
      process.env.HALL_ENFORCE_ADMIN_MFA = "true";
      try {
        expect(
          (
            await api.get("/admin/sellers", {
              headers: oldHeaders,
              validateStatus: () => true,
            })
          ).status,
        ).toBe(401);
      } finally {
        delete process.env.HALL_ENFORCE_ADMIN_MFA;
      }
      const enrollment = await api.post(
        "/auth/mfa/factors",
        { provider: "totp", issuer: "Courtyard Test" },
        { headers: oldHeaders },
      );
      const factorId = enrollment.data.mfa_factor.id;
      const secret = enrollment.data.secret;
      expect(enrollment.data.otpauth_url.startsWith("otpauth://totp/")).toBe(
        true,
      );
      const pg = container.resolve<any>(
        ContainerRegistrationKeys.PG_CONNECTION,
      );
      const persisted = await pg("auth_mfa_factor")
        .where({ id: factorId })
        .first();
      expect(persisted.provider_metadata.secret.startsWith("v1:")).toBe(true);
      expect(persisted.provider_metadata.secret === secret).toBe(false);
      await api.post(
        `/auth/mfa/factors/${factorId}/verify`,
        { code: generateTotpCode({ secret }) },
        { headers: oldHeaders },
      );
      const stale = await api.get("/admin/sellers", {
        headers: oldHeaders,
        validateStatus: () => true,
      });
      expect(stale.status).toBe(401);
      expect(
        (
          await api.post(
            "/auth/mfa/recovery-codes",
            {},
            { headers: oldHeaders, validateStatus: () => true },
          )
        ).status,
      ).toBe(401);
      const challenge = await login();
      expect(challenge.data.mfa_required).toBe(true);
      const pendingHeaders = {
        authorization: `Bearer ${challenge.data.token}`,
      };
      expect(
        (
          await api.get("/admin/sellers", {
            headers: pendingHeaders,
            validateStatus: () => true,
          })
        ).status,
      ).toBe(401);
      expect(
        (
          await api.post(
            "/auth/mfa/recovery-codes",
            {},
            { headers: pendingHeaders, validateStatus: () => true },
          )
        ).status,
      ).toBe(401);
      expect(
        (
          await api.post(
            "/auth/token/refresh",
            {},
            { headers: oldHeaders, validateStatus: () => true },
          )
        ).status,
      ).toBe(401);
      expect(
        (
          await api.post(
            "/hall/staff/logout",
            { all: true },
            { headers: pendingHeaders, validateStatus: () => true },
          )
        ).status,
      ).toBe(401);
      const otherEmail = "mfa-other@hall.example";
      await auth.register("emailpass", {
        body: { email: otherEmail, password },
      });
      const other = await api.post("/auth/user/emailpass", {
        email: otherEmail,
        password,
      });
      const challengeUrl = `/auth/mfa/challenges/${challenge.data.mfa_challenge.id}/verify`;
      const mismatch = await api.post(
        challengeUrl,
        { method: "totp", code: generateTotpCode({ secret }) },
        {
          headers: { authorization: `Bearer ${other.data.token}` },
          validateStatus: () => true,
        },
      );
      expect(mismatch.status).toBe(401);
      const acceptedTotp = generateTotpCode({ secret });
      const concurrent = await Promise.all(
        [1, 2].map(() =>
          api.post(
            challengeUrl,
            { method: "totp", code: acceptedTotp },
            { headers: pendingHeaders, validateStatus: () => true },
          ),
        ),
      );
      expect(
        concurrent.filter((response) => response.status === 200),
      ).toHaveLength(1);
      const checked = concurrent.find((response) => response.status === 200)!;
      const fullHeaders = { authorization: `Bearer ${checked.data.token}` };
      expect(
        (await api.get("/admin/sellers", { headers: fullHeaders })).status,
      ).toBe(200);
      const secondChallenge = await login();
      const reusedTotp = await api.post(
        `/auth/mfa/challenges/${secondChallenge.data.mfa_challenge.id}/verify`,
        { method: "totp", code: acceptedTotp },
        {
          headers: { authorization: `Bearer ${secondChallenge.data.token}` },
          validateStatus: () => true,
        },
      );
      // When the clock has not advanced, an independently issued challenge must
      // not accept the same authenticator code a second time.
      expect(reusedTotp.status).toBe(401);
      const duplicate = await api.post(
        challengeUrl,
        { method: "totp", code: generateTotpCode({ secret }) },
        { headers: pendingHeaders, validateStatus: () => true },
      );
      expect(duplicate.status).toBeGreaterThanOrEqual(400);
      const refreshed = await api.post(
        "/auth/token/refresh",
        {},
        { headers: fullHeaders },
      );
      expect(
        (
          await api.get("/admin/sellers", {
            headers: { authorization: `Bearer ${refreshed.data.token}` },
          })
        ).status,
      ).toBe(200);
      const recovery = await api.post(
        "/auth/mfa/recovery-codes",
        { count: 2 },
        { headers: fullHeaders },
      );
      expect(recovery.data.recovery_codes).toHaveLength(2);
      const recoveryLogin = await login();
      const recoveryUrl = `/auth/mfa/challenges/${recoveryLogin.data.mfa_challenge.id}/verify`;
      const recovered = await api.post(
        recoveryUrl,
        { method: "recovery_code", code: recovery.data.recovery_codes[0] },
        { headers: { authorization: `Bearer ${recoveryLogin.data.token}` } },
      );
      expect(
        (
          await api.get("/admin/sellers", {
            headers: { authorization: `Bearer ${recovered.data.token}` },
          })
        ).status,
      ).toBe(200);
      const reusedLogin = await login();
      const reused = await api.post(
        `/auth/mfa/challenges/${reusedLogin.data.mfa_challenge.id}/verify`,
        { method: "recovery_code", code: recovery.data.recovery_codes[0] },
        {
          headers: { authorization: `Bearer ${reusedLogin.data.token}` },
          validateStatus: () => true,
        },
      );
      expect(reused.status).toBeGreaterThanOrEqual(400);
    });
  },
});
