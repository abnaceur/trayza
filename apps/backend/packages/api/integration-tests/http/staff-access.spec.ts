import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { ContainerRegistrationKeys, Modules } from "@medusajs/framework/utils";
import { HALL_ACCESS } from "../../src/modules/hall-access";
import HallAccessService from "../../src/modules/hall-access/service";
import { accessDb } from "../../src/lib/staff-session";
import { decryptMail, deliverStaffMail } from "../../src/lib/staff-mail";
import seed from "../../src/scripts/seed";
import { randomUUID } from "node:crypto";

jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    const password = process.env.HALL_DEMO_PASSWORD!;
    const login = async (email: string, pass = password) => ({
      authorization: `Bearer ${(await api.post("/auth/user/emailpass", { email, password: pass })).data.token}`,
    });
    const user = async (email: string) => {
      const c = getContainer(),
        auth = c.resolve(Modules.AUTH),
        u = await c.resolve(Modules.USER).createUsers({ email });
      const registered = await auth.register("emailpass", {
        body: { email, password },
      });
      await auth.updateAuthIdentities({
        id: registered.authIdentity!.id,
        app_metadata: { user_id: u.id },
      });
      return { ...u, identity: registered.authIdentity!.id };
    };
    const fixture = async () => {
      const c = getContainer(),
        service = c.resolve<HallAccessService>(HALL_ACCESS);
      const venue = await service.createHallVenues({
        name: "Access test venue",
      });
      const admin = await user(`manager-${randomUUID()}@hall.example`);
      await service.createHallAssignments({
        actor_type: "user",
        actor_id: admin.id,
        role: "venue_admin",
        venue_id: venue.id,
        vendor_id: null,
        created_by: "test",
      });
      return { c, service, venue, admin, headers: await login(admin.email) };
    };
    it("persists scopes, refuses escalation and cross-venue grants, and invalidates sessions when a role is revoked", async () => {
      const { c, service, venue, headers } = await fixture();
      await seed({ container: c } as any);
      const query = c.resolve(ContainerRegistrationKeys.QUERY);
      const { data: sellers } = await query.graph({
        entity: "seller",
        fields: ["id"],
        filters: {},
      });
      const [seedVendor] = await service.listHallVendors({
        seller_id: sellers[0].id,
      });
      // This fixture assigns its vendor to the test venue before staff is granted.
      await service.deleteHallAssignments(
        (await service.listHallAssignments({ vendor_id: seedVendor.id })).map(
          (a) => a.id,
        ),
      );
      const vendor = await service.updateHallVendors({
        id: seedVendor.id,
        venue_id: venue.id,
      });
      const otherVenue = await service.createHallVenues({
        name: "Other venue",
      });
      const kitchen = await user("scoped-kitchen@hall.example");
      const payload = {
        actor_type: "user",
        actor_id: kitchen.id,
        role: "kitchen_operator",
        venue_id: venue.id,
        vendor_id: vendor.id,
        expires_at: null,
        reason: "Kitchen service assignment",
      };
      const before = await login(kitchen.email);
      const granted = await api.post("/hall/staff/assignments", payload, {
        headers,
      });
      expect(granted.status).toBe(201);
      expect(
        (
          await api.get("/hall/staff/me", {
            headers: before,
            validateStatus: () => true,
          })
        ).status,
      ).toBe(401);
      const kitchenHeaders = await login(kitchen.email);
      const own = await api.get("/hall/staff/access", {
        headers: kitchenHeaders,
      });
      expect(own.data.vendors.map((v: any) => v.id)).toEqual([vendor.id]);
      expect(own.data.venues.map((v: any) => v.id)).toEqual([venue.id]);
      expect(
        (
          await api.get(
            `/hall/staff/assignments?venue_id=${venue.id}&vendor_id=${vendor.id}`,
            { headers: kitchenHeaders, validateStatus: () => true },
          )
        ).status,
      ).toBeGreaterThanOrEqual(400);
      expect(
        (
          await api.get("/admin/sellers", {
            headers: kitchenHeaders,
            validateStatus: () => true,
          })
        ).status,
      ).toBeGreaterThanOrEqual(400);
      for (const changed of [
        { role: "platform_admin", venue_id: null, vendor_id: null },
        { venue_id: otherVenue.id },
        { role: "support_auditor", vendor_id: null },
      ]) {
        expect(
          (
            await api.post(
              "/hall/staff/assignments",
              { ...payload, ...changed },
              { headers, validateStatus: () => true },
            )
          ).status,
        ).toBeGreaterThanOrEqual(400);
      }
      expect(
        (
          await api.get(`/hall/staff/assignments?venue_id=${otherVenue.id}`, {
            headers,
            validateStatus: () => true,
          })
        ).status,
      ).toBeGreaterThanOrEqual(400);
      const url = `/hall/staff/assignments/${granted.data.assignment.id}/revoke`;
      expect(
        (
          await api.post(
            url,
            { version: 99, reason: "Wrong version must fail" },
            { headers, validateStatus: () => true },
          )
        ).status,
      ).toBe(409);
      await api.post(
        url,
        { version: 1, reason: "End of kitchen assignment" },
        { headers },
      );
      expect(
        (
          await api.get("/hall/staff/access", {
            headers: kitchenHeaders,
            validateStatus: () => true,
          })
        ).status,
      ).toBe(401);
      const audit = await accessDb(c)("hall_access_audit").where({
        target_id: granted.data.assignment.id,
      });
      expect(audit.map((a) => a.action).sort()).toEqual([
        "staff.assignment.grant",
        "staff.assignment.revoke",
      ]);
      // Constraints prevent malformed rows even outside the HTTP validation layer.
      await expect(
        service.createHallAssignments({
          actor_type: "user",
          actor_id: kitchen.id,
          role: "kitchen_operator",
          venue_id: otherVenue.id,
          vendor_id: vendor.id,
          created_by: "test",
        }),
      ).rejects.toThrow();
    });
    it("delivers a private invitation, consumes it once, and completes password reset with old sessions rejected", async () => {
      const { c, venue, headers } = await fixture();
      const email = `invite-${randomUUID()}@hall.example`;
      const invitation = await api.post(
        "/hall/staff/invitations",
        {
          email,
          role: "floor_runner",
          venue_id: venue.id,
          vendor_id: null,
          expires_at: null,
          reason: "First service runner",
        },
        { headers },
      );
      expect(invitation.data.delivery).toBe("pending");
      expect(invitation.data.token).toBeUndefined();
      const db = accessDb(c);
      const mail = await db("hall_access_mail")
        .where({ token_id: invitation.data.id })
        .first();
      const data = decryptMail(mail.encrypted_payload);
      expect(mail.encrypted_payload).not.toContain(email);
      const token = new URL(data.url).hash.split("=")[1];
      const row = await db("hall_access_token")
        .where({ id: invitation.data.id })
        .first();
      expect(JSON.stringify(row)).not.toContain(token);
      await deliverStaffMail(c);
      expect(
        (await db("hall_access_mail").where({ id: mail.id }).first()).status,
      ).toBe("sent");
      const accept = () =>
        api.post(
          "/hall/auth/link",
          { kind: "invite", token, password, firstName: "Runner" },
          { validateStatus: () => true },
        );
      const accepted = await Promise.all([accept(), accept()]);
      expect(accepted.filter((r) => r.status === 200)).toHaveLength(1);
      const session = await login(email);
      expect(
        (await api.get("/hall/staff/me", { headers: session })).data.user.email,
      ).toBe(email);
      expect(
        (await api.get("/hall/staff/access", { headers: session })).data
          .assignments[0].role,
      ).toBe("floor_runner");
      const requested = await api.post("/hall/auth/reset-request", {
        email,
        actor: "user",
      });
      const unknown = await api.post("/hall/auth/reset-request", {
        email: "missing@hall.example",
        actor: "user",
      });
      expect(requested.status).toBe(202);
      expect(unknown.data).toEqual(requested.data);
      const reset = await db("hall_access_token")
        .where({ email, kind: "reset" })
        .first();
      const resetMail = await db("hall_access_mail")
        .where({ token_id: reset.id })
        .first();
      const resetToken = new URL(
        decryptMail(resetMail.encrypted_payload).url,
      ).hash.split("=")[1];
      const newPassword = `${password}-changed`;
      const resetInput = {
        kind: "reset",
        token: resetToken,
        password: newPassword,
      };
      await api.post("/hall/auth/link", resetInput);
      expect(
        (
          await api.get("/hall/staff/me", {
            headers: session,
            validateStatus: () => true,
          })
        ).status,
      ).toBe(401);
      expect(
        (
          await api.post(
            "/auth/token/refresh",
            {},
            { headers: session, validateStatus: () => true },
          )
        ).status,
      ).toBe(401);
      expect(
        (
          await api.post("/hall/auth/link", resetInput, {
            validateStatus: () => true,
          })
        ).status,
      ).toBeGreaterThanOrEqual(400);
      expect(
        (
          await api.post(
            "/auth/user/emailpass",
            { email, password },
            { validateStatus: () => true },
          )
        ).status,
      ).toBe(401);
      const fresh = await login(email, newPassword);
      await api.post("/hall/staff/logout", { all: true }, { headers: fresh });
      expect(
        (
          await api.get("/hall/staff/me", {
            headers: fresh,
            validateStatus: () => true,
          })
        ).status,
      ).toBe(401);
      expect(
        (
          await api.post(
            "/auth/user/emailpass/reset-password",
            { identifier: email },
            { validateStatus: () => true },
          )
        ).status,
      ).toBe(403);
    });
    it("cancels invitations, enforces reset throttling, and invalidates tokens after a native credential change", async () => {
      const { c, venue, admin, headers } = await fixture();
      const email = "cancelled-staff@hall.example";
      const issued = await api.post(
        "/hall/staff/invitations",
        {
          email,
          role: "floor_runner",
          venue_id: venue.id,
          vendor_id: null,
          expires_at: null,
          reason: "Service staffing",
        },
        { headers },
      );
      const db = accessDb(c),
        mail = await db("hall_access_mail")
          .where({ token_id: issued.data.id })
          .first();
      const token = new URL(decryptMail(mail.encrypted_payload).url).hash.split(
        "=",
      )[1];
      await api.post(
        `/hall/staff/invitations/${issued.data.id}/cancel`,
        { reason: "Service cancelled" },
        { headers },
      );
      expect(
        (
          await api.post(
            "/hall/auth/link",
            { kind: "invite", token, password },
            { validateStatus: () => true },
          )
        ).status,
      ).toBeGreaterThanOrEqual(400);
      expect(
        (
          await db("hall_access_mail")
            .where({ token_id: issued.data.id })
            .first()
        ).encrypted_payload,
      ).toBeNull();
      for (let n = 0; n < 3; n++)
        expect(
          (
            await api.post("/hall/auth/reset-request", {
              email: "rate-test@hall.example",
              actor: "user",
            })
          ).status,
        ).toBe(202);
      expect(
        (
          await api.post(
            "/hall/auth/reset-request",
            { email: "rate-test@hall.example", actor: "user" },
            { validateStatus: () => true },
          )
        ).status,
      ).toBe(429);
      for (const path of [
        "/auth/user/emailpass/reset-password/",
        "/auth/%75ser/emailpass/reset-password",
      ]) {
        expect(
          (
            await api.post(
              path,
              { identifier: admin.email },
              { validateStatus: () => true },
            )
          ).status,
        ).toBe(403);
      }
      await c
        .resolve(Modules.AUTH)
        .updateProvider("emailpass", {
          entity_id: admin.email,
          password: `${password}-rotated`,
        });
      expect(
        (
          await api.get("/hall/staff/me", {
            headers,
            validateStatus: () => true,
          })
        ).status,
      ).toBe(401);
    });
    it("rejects expired invitations and rechecks the inviter's current authority", async () => {
      const { c, venue, admin, headers } = await fixture();
      const email = "revoked-invite@hall.example";
      const issued = await api.post(
        "/hall/staff/invitations",
        {
          email,
          role: "floor_runner",
          venue_id: venue.id,
          vendor_id: null,
          expires_at: null,
          reason: "Temporary staffing",
        },
        { headers },
      );
      const db = accessDb(c),
        mail = await db("hall_access_mail")
          .where({ token_id: issued.data.id })
          .first();
      const token = new URL(decryptMail(mail.encrypted_payload).url).hash.split(
        "=",
      )[1];
      await db("hall_assignment")
        .where({ actor_id: admin.id })
        .update({ revoked_at: new Date() });
      expect(
        (
          await api.post(
            "/hall/auth/link",
            { kind: "invite", token, password },
            { validateStatus: () => true },
          )
        ).status,
      ).toBeGreaterThanOrEqual(400);
      await db("hall_assignment")
        .where({ actor_id: admin.id })
        .update({ revoked_at: null });
      await db("hall_access_token")
        .where({ id: issued.data.id })
        .update({ expires_at: new Date(0) });
      expect(
        (
          await api.post(
            "/hall/auth/link",
            { kind: "invite", token, password },
            { validateStatus: () => true },
          )
        ).status,
      ).toBeGreaterThanOrEqual(400);
    });
  },
});
