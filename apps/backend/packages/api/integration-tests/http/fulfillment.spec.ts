import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { randomUUID, createHash } from "node:crypto";
import { Modules } from "@medusajs/framework/utils";
import { decode } from "jsonwebtoken";
import seed from "../../src/scripts/seed";
import { trainingOrder } from "../../src/scripts/lib/training-order";
import { accessDb } from "../../src/lib/staff-session";
import { HALL_ACCESS } from "../../src/modules/hall-access";
import HallAccessService from "../../src/modules/hall-access/service";
jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    const fixture = async () => {
      const c = getContainer();
      await seed({ container: c } as any);
      const db = accessDb(c),
        paid = await trainingOrder(c),
        login = async (email: string, actor = "member") => ({
          authorization: `Bearer ${(await api.post(`/auth/${actor}/emailpass`, { email, password: process.env.HALL_DEMO_PASSWORD! })).data.token}`,
        });
      const admin = await login("venue@hall.example", "user"),
        ember = await login("ember@hall.example"),
        vendors = await db("hall_vendor_order").where({
          master_id: paid.master_id,
        });
      const ready = async () => {
        for (const v of vendors)
          for (const [i, status] of [
            "ACCEPTED",
            "PREPARING",
            "READY",
          ].entries())
            await api.post(
              "/hall/operations/orders",
              {
                id: v.id,
                version: i + 1,
                key: randomUUID(),
                reason: "Kitchen rehearsal transition",
                command: { action: "transition", status },
              },
              { headers: admin },
            );
      };
      const runner = async () => {
        const users = c.resolve(Modules.USER),
          auth = c.resolve(Modules.AUTH),
          email = `runner-${randomUUID()}@hall.example`,
          u = await users.createUsers({ email });
        const r = await auth.register("emailpass", {
          body: { email, password: process.env.HALL_DEMO_PASSWORD! },
        });
        await auth.updateAuthIdentities({
          id: r.authIdentity!.id,
          app_metadata: { user_id: u.id },
        });
        await c
          .resolve<HallAccessService>(HALL_ACCESS)
          .createHallAssignments({
            actor_type: "user",
            actor_id: u.id,
            role: "floor_runner",
            venue_id: "hall_courtyard",
            created_by: "test",
          });
        return login(email, "user");
      };
      return { c, db, paid, admin, ember, vendors, ready, runner };
    };
    it("issues scoped expiring guest tracking, preserves independent status and refuses another guest or revoked capability", async () => {
      const { db, paid, admin, vendors } = await fixture(),
        headers = { "x-hall-guest": paid.credential };
      const access = await api.post(
        "/hall/guest/order-access",
        { master_id: paid.master_id },
        { headers },
      );
      expect(access.status).toBe(200);
      const token = access.data.issued_tracking;
      expect((await db("hall_tracking_token").first()).token_hash).toBe(
        createHash("sha256").update(token).digest("hex"),
      );
      const read = () =>
        api.post("/hall/guest/track", {
          master_id: paid.master_id,
          tracking_token: token,
        });
      expect((await read()).data.order.vendors).toHaveLength(1);
      expect((await read()).data.order).not.toHaveProperty("guest_details");
      expect((await read()).data.order.amount_fils).toBe(4200);
      await api.post(
        "/hall/operations/orders",
        {
          id: vendors[0].id,
          version: 1,
          key: randomUUID(),
          reason: "Accepted in own kitchen",
          command: { action: "transition", status: "ACCEPTED" },
        },
        { headers: admin },
      );
      const states = (await read()).data.order.vendors;
      expect(states.find((v: any) => v.id === vendors[0].id).status).toBe(
        "ACCEPTED",
      );
      expect(states.filter((v: any) => v.status === "NEW")).toHaveLength(0);
      expect(
        (
          await api.post(
            "/hall/guest/order-access",
            { master_id: paid.master_id },
            {
              headers: { "x-hall-guest": "wrong" },
              validateStatus: () => true,
            },
          )
        ).status,
      ).toBe(404);
      expect(
        (
          await api.post(
            "/hall/guest/track",
            { master_id: "wrong", tracking_token: token },
            { validateStatus: () => true },
          )
        ).status,
      ).toBe(404);
      await db("hall_tracking_token")
        .where({ master_id: paid.master_id })
        .update({ revoked_at: new Date() });
      expect(
        (
          await api.post(
            "/hall/guest/track",
            { master_id: paid.master_id, tracking_token: token },
            { validateStatus: () => true },
          )
        ).status,
      ).toBe(404);
    });
    it("atomically claims and delivers a combined table order with one runner and protects against competing or partial claims", async () => {
      const { db, paid, ready, runner, ember } = await fixture();
      await ready();
      const runners = await Promise.all([runner(), runner()]),
        rows = await db("hall_vendor_order").where({
          master_id: paid.master_id,
        }),
        items = rows.map((r) => ({ id: r.id, version: r.version })),
        command = {
          master_id: paid.master_id,
          key: randomUUID(),
          action: "claim",
          items,
          reason: "Combined table delivery",
        };
      const responses = await Promise.all(
        runners.map((headers) =>
          api.post("/hall/operations/runner", command, {
            headers,
            validateStatus: () => true,
          }),
        ),
      );
      expect(responses.map((r) => r.status).sort()).toEqual([200, 409]);
      const winner = responses[0].status === 200 ? 0 : 1;
      const view = (
        await api.get("/hall/operations/runner?venue_id=hall_courtyard", {
          headers: runners[winner],
        })
      ).data.orders;
      expect(view).toHaveLength(1);
      expect(view.every((r: any) => r.claimed_by_me)).toBe(true);
      expect(view[0]).not.toHaveProperty("amount_fils");
      const deliver = {
        ...command,
        key: randomUUID(),
        action: "deliver",
        items: view.map((v: any) => ({ id: v.id, version: v.version })),
      };
      expect(
        (
          await api.post("/hall/operations/runner", deliver, {
            headers: runners[1 - winner],
            validateStatus: () => true,
          })
        ).status,
      ).toBe(409);
      expect(
        (
          await api.post("/hall/operations/runner", deliver, {
            headers: ember,
            validateStatus: () => true,
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await api.post(
            "/hall/operations/runner",
            {
              ...deliver,
              key: randomUUID(),
              items: [deliver.items[0], { id: "foreign-order", version: 1 }],
            },
            { headers: runners[winner], validateStatus: () => true },
          )
        ).status,
      ).toBe(403);
      expect(
        await db("hall_vendor_order").where({
          master_id: paid.master_id,
          status: "DELIVERED",
        }),
      ).toHaveLength(0);
      await api.post("/hall/operations/runner", deliver, {
        headers: runners[winner],
      });
      await api.post("/hall/operations/runner", deliver, {
        headers: runners[winner],
      });
      expect(
        (await db("hall_master_order").where({ id: paid.master_id }).first())
          .status,
      ).toBe("COMPLETED");
      expect(
        await db("hall_order_audit").where({
          master_id: paid.master_id,
          event: "fulfillment.deliver",
        }),
      ).toHaveLength(1);
    });
    it("scopes kitchen heartbeat and acknowledgement and exposes offline devices to the venue", async () => {
      const { db, admin, ember, vendors } = await fixture(),
        item = await db("hall_food_item")
          .where({ id: "hfi_ember_signature" })
          .first(),
        own = vendors.find((v) => v.vendor_id === item.vendor_id)!;
      const data = {
        venue_id: "hall_courtyard",
        vendor_id: own.vendor_id,
        device_key: randomUUID(),
        label: "Kitchen tablet A",
        seen: vendors.map((v) => v.id),
      };
      await api.post("/hall/operations/devices", data, { headers: ember });
      expect(
        await db("hall_kitchen_ticket").whereNotNull("seen_at"),
      ).toHaveLength(1);
      expect(
        (
          await api.get("/hall/operations/devices?venue_id=hall_courtyard", {
            headers: admin,
          })
        ).data.devices[0].online,
      ).toBe(true);
      expect(
        (
          await api.get("/hall/operations/devices?venue_id=hall_courtyard", {
            headers: ember,
            validateStatus: () => true,
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await api.post(
            "/hall/operations/devices",
            {
              ...data,
              vendor_id: (await db("hall_food_item").where({ id: "hfi_crumb_signature" }).first()).vendor_id,
            },
            { headers: ember, validateStatus: () => true },
          )
        ).status,
      ).toBe(403);
      await db("hall_kitchen_device").update({
        last_seen_at: new Date(Date.now() - 60000),
      });
      expect(
        (
          await api.get("/hall/operations/devices?venue_id=hall_courtyard", {
            headers: admin,
          })
        ).data.devices[0].online,
      ).toBe(false);
    });
    it("renews operational sessions within a service shift but excludes venue administrators and expired or revoked sessions", async () => {
      const { db, admin, ember } = await fixture();
      expect(
        (
          await api.post(
            "/hall/operations/renew",
            {},
            { headers: admin, validateStatus: () => true },
          )
        ).status,
      ).toBe(403);
      const token = ember.authorization.slice(7),
        claims = decode(token) as any,
        sid = claims.app_metadata.hall_session;
      const renewed = await api.post(
        "/hall/operations/renew",
        {},
        { headers: ember },
      );
      expect(renewed.status).toBe(200);
      expect(renewed.data.token).toBeTruthy();
      await db("hall_session")
        .where({ id: sid })
        .update({ created_at: new Date(Date.now() - 9 * 3600000) });
      expect(
        (
          await api.post(
            "/hall/operations/renew",
            {},
            { headers: ember, validateStatus: () => true },
          )
        ).status,
      ).toBe(401);
      await db("hall_session")
        .where({ id: sid })
        .update({ revoked_at: new Date() });
      expect(
        (
          await api.get(
            "/hall/operations/orders?venue_id=hall_courtyard&vendor_id=wrong",
            { headers: ember, validateStatus: () => true },
          )
        ).status,
      ).toBe(401);
    });
  },
});
