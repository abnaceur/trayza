import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { randomUUID } from "node:crypto";
import { accessDb } from "../../src/lib/staff-session";
import retention from "../../src/jobs/marketing-enquiry-retention";
import seed from "../../src/scripts/seed";
import { GET as listEnquiries } from "../../src/api/hall/operations/enquiries/route";
import { Modules } from "@medusajs/framework/utils";
jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    const input = () => ({
      key: randomUUID(),
      name: "Demo Owner",
      email: `enquiry-${randomUUID()}@hall.example`,
      restaurant: "Fictional test cafe",
      phone: "",
      locations: 2,
      plan: "service",
      billing: "annual",
      language: "ar",
      message: "A demo, please.",
      website: "",
      consent: true,
    });
    const post = (body: unknown) =>
      api.post("/hall/public/enquiries", body, { validateStatus: () => true });
    it("persists bilingual plan selection and deduplicates concurrent retries without accepting changed payloads", async () => {
      const data = input();
      const responses = await Promise.all([post(data), post(data)]);
      expect(responses.map((r) => r.status)).toEqual([202, 202]);
      const rows = await accessDb(getContainer())(
        "hall_marketing_enquiry",
      ).where({ request_key: data.key });
      expect(rows).toHaveLength(1);
      expect(rows[0]).toMatchObject({
        plan: "service",
        billing: "annual",
        language: "ar",
        locations: 2,
        consent_version: "2026-10-21",
      });
      expect((await post({ ...data, plan: "menu" })).status).toBe(409);
    });
    it("rejects missing consent, invalid plans, oversized content and bot fields", async () => {
      for (const patch of [
        { consent: false },
        { plan: "free" },
        { locations: 0 },
        { email: "bad" },
        { message: "x".repeat(2001) },
        { website: "spam" },
      ]) {
        expect((await post({ ...input(), ...patch })).status).toBe(400);
      }
      expect(
        (await post({ ...input(), message: "x".repeat(15000) })).status,
      ).toBe(413);
    });
    it("limits repeated intake by address while allowing retries of saved requests", async () => {
      const data = input();
      for (let i = 0; i < 5; i++)
        expect((await post({ ...data, key: randomUUID() })).status).toBe(202);
      expect((await post({ ...data, key: randomUUID() })).status).toBe(429);
    });
    it("protects the inbox from anonymous and venue accounts; authorised platform reads are paginated", async () => {
      expect(
        (
          await api.get("/hall/operations/enquiries", {
            validateStatus: () => true,
          })
        ).status,
      ).toBe(401);
      const c = getContainer();
      await seed({ container: c } as any);
      const token = (
        await api.post("/auth/user/emailpass", {
          email: "venue@hall.example",
          password: process.env.HALL_DEMO_PASSWORD,
        })
      ).data.token;
      expect(
        (
          await api.get("/hall/operations/enquiries", {
            headers: { authorization: `Bearer ${token}` },
            validateStatus: () => true,
          })
        ).status,
      ).toBe(403);
      const user = await c
        .resolve(Modules.USER)
        .createUsers({ email: `marketing-admin-${randomUUID()}@hall.example` });
      await accessDb(c)("hall_assignment").insert({
        id: `ha_${randomUUID()}`,
        actor_type: "user",
        actor_id: user.id,
        role: "platform_admin",
        created_by: "test",
      });
      await post(input());
      let result: any;
      const req = {
        scope: c,
        auth_context: {
          actor_type: "user",
          actor_id: user.id,
          app_metadata: { hall_mfa: true },
        },
        query: { limit: "1", offset: "0" },
      };
      await listEnquiries(
        req as any,
        {
          setHeader: () => {},
          json: (body: unknown) => {
            result = body;
          },
        } as any,
      );
      expect(result.enquiries).toHaveLength(1);
      expect(result.enquiries[0].request_hash).toBeUndefined();
      expect(result.pagination.total).toBeGreaterThan(0);
      await expect(
        listEnquiries(
          {
            ...req,
            auth_context: { ...req.auth_context, app_metadata: {} },
          } as any,
          {} as any,
        ),
      ).rejects.toThrow();
    });
    it("removes expired enquiries and retains recent ones", async () => {
      const old = input(),
        recent = input();
      await post(old);
      await post(recent);
      const db = accessDb(getContainer());
      await db("hall_marketing_enquiry")
        .where({ request_key: old.key })
        .update({ created_at: new Date(Date.now() - 181 * 86400000) });
      await retention(getContainer());
      expect(
        await db("hall_marketing_enquiry")
          .where({ request_key: old.key })
          .first(),
      ).toBeUndefined();
      expect(
        await db("hall_marketing_enquiry")
          .where({ request_key: recent.key })
          .first(),
      ).toBeDefined();
    });
  },
});
