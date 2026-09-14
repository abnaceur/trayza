import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { Modules } from "@medusajs/framework/utils";
import { randomUUID } from "node:crypto";
import HallAccessService from "../../src/modules/hall-access/service";
import { HALL_ACCESS } from "../../src/modules/hall-access";
import { accessDb } from "../../src/lib/staff-session";
import { isOpenAt } from "../../src/lib/venue-schema";
jest.setTimeout(120000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    const fixture = async () => {
      const c = getContainer(),
        hall = c.resolve<HallAccessService>(HALL_ACCESS),
        auth = c.resolve(Modules.AUTH),
        password = process.env.HALL_DEMO_PASSWORD!;
      const venue = await hall.createHallVenues({ name: "Venue QR test" }),
        other = await hall.createHallVenues({ name: "Other venue" });
      const user = await c
        .resolve(Modules.USER)
        .createUsers({ email: `qr-${randomUUID()}@hall.example` });
      const identity = await auth.register("emailpass", {
        body: { email: user.email, password },
      });
      await auth.updateAuthIdentities({
        id: identity.authIdentity!.id,
        app_metadata: { user_id: user.id },
      });
      await hall.createHallAssignments({
        actor_type: "user",
        actor_id: user.id,
        role: "venue_admin",
        venue_id: venue.id,
        created_by: "test",
      });
      const headers = {
        authorization: `Bearer ${(await api.post("/auth/user/emailpass", { email: user.email, password })).data.token}`,
      };
      const send = (
        command: Record<string, unknown>,
        key = randomUUID(),
        venue_id = venue.id,
      ) =>
        api.post(
          "/hall/operations/venue",
          { venue_id, key, reason: "QR integration verification", command },
          { headers, validateStatus: () => true },
        );
      const read = () =>
        api.get(`/hall/operations/venue?venue_id=${venue.id}`, { headers });
      const zone = (
        await send({
          type: "zone",
          name: "Garden",
          name_ar: "الحديقة",
          active: true,
        })
      ).data;
      const table = (
        await send({
          type: "table",
          zone_id: zone.id,
          label: "Table 12",
          label_ar: "طاولة ١٢",
          active: true,
        })
      ).data;
      return { c, hall, venue, other, user, headers, send, read, zone, table };
    };
    it("creates exactly one table on concurrent retries, scopes every write, versions changes and atomically rotates/revokes printed QR links", async () => {
      const { c, venue, other, headers, send, read, zone, table } =
        await fixture();
      const key = randomUUID(),
        command = {
          type: "table",
          zone_id: zone.id,
          label: "Table 13",
          label_ar: "طاولة ١٣",
          active: true,
        };
      const replay = await Promise.all([
        send(command, key),
        send(command, key),
      ]);
      expect(replay.map((r) => r.status)).toEqual([200, 200]);
      expect(replay[0].data).toEqual(replay[1].data);
      expect(
        (await send({ ...command, label: "Other label" }, key)).status,
      ).toBe(409);
      expect((await send(command, randomUUID(), other.id)).status).toBe(403);
      expect(
        (
          await api.get(`/hall/operations/venue?venue_id=${other.id}`, {
            headers,
            validateStatus: () => true,
          })
        ).status,
      ).toBe(403);
      expect(
        (
          await api.get(`/hall/operations/venue?venue_id=${venue.id}`, {
            validateStatus: () => true,
          })
        ).status,
      ).toBe(401);
      const rotate = {
        type: "qr.rotate",
        table_id: table.id,
        version: table.version,
        expires_at: null,
      };
      const rotations = await Promise.all([send(rotate), send(rotate)]);
      expect(rotations.map((r) => r.status).sort()).toEqual([200, 409]);
      let state = (await read()).data;
      expect(state.tables).toHaveLength(2);
      expect(state.qr).toHaveLength(1);
      expect(state.qr[0].image).toMatch(/^data:image\/png;base64,/);
      const token = new URL(state.qr[0].url).pathname.split("/").pop();
      expect(token).toMatch(/^[\w-]{43}$/);
      const resolved = await api.post("/hall/guest/resolve", { token });
      expect(resolved.status).toBe(200);
      expect(resolved.data.table.label).toBe("Table 12");
      expect(resolved.data).not.toHaveProperty("qr");
      expect(resolved.data.venue).not.toHaveProperty("id");
      const updated = state.tables.find((t: any) => t.id === table.id);
      expect((await send({ ...rotate, version: updated.version })).status).toBe(
        200,
      );
      expect(
        (
          await api.post(
            "/hall/guest/resolve",
            { token },
            { validateStatus: () => true },
          )
        ).status,
      ).toBe(404);
      state = (await read()).data;
      const current = state.qr[0].url.split("/").pop();
      expect(
        (
          await send({
            type: "qr.revoke",
            table_id: table.id,
            version: state.tables.find((t: any) => t.id === table.id).version,
          })
        ).status,
      ).toBe(200);
      expect(
        (
          await api.post(
            "/hall/guest/resolve",
            { token: current },
            { validateStatus: () => true },
          )
        ).status,
      ).toBe(404);
      const audit = await accessDb(c)("hall_operation_audit").where({
        venue_id: venue.id,
      });
      expect(audit).toHaveLength(6);
      expect(JSON.stringify(audit)).not.toContain(token);
      expect(
        await accessDb(c)("hall_qr_code")
          .where({ venue_id: venue.id })
          .whereNull("revoked_at"),
      ).toHaveLength(0);
    });
    it("rejects expired, inactive and foreign seating; resolves closure and weekly UAE hours without exposing setup data", async () => {
      const { c, venue, other, send, read, zone, table } = await fixture();
      const foreignId = `hz_${randomUUID()}`;
      await accessDb(c)("hall_seating_zone").insert({
        id: foreignId,
        venue_id: other.id,
        name: "Other",
        name_ar: "أخرى",
      });
      expect(
        (
          await send({
            type: "table",
            zone_id: foreignId,
            label: "Foreign",
            label_ar: "أخرى",
            active: true,
          })
        ).status,
      ).toBe(400);
      expect(
        (
          await send({
            type: "qr.rotate",
            table_id: table.id,
            version: table.version,
            expires_at: new Date(Date.now() - 1000).toISOString(),
          })
        ).status,
      ).toBe(400);
      await send({
        type: "qr.rotate",
        table_id: table.id,
        version: table.version,
        expires_at: null,
      });
      const state = (await read()).data,
        token = state.qr[0].url.split("/").pop();
      const profile = {
        type: "profile",
        version: 1,
        name: "Test hall",
        name_ar: "قاعة الاختبار",
        address: "Dubai",
        address_ar: "دبي",
        support_email: "",
        tax_registration_number: "",
        ordering_open: false,
        closure_message: "Private event",
        table_delivery: true,
        pickup: true,
        hours: {},
      };
      expect((await send(profile)).status).toBe(200);
      const closed = (await api.post("/hall/guest/resolve", { token })).data;
      expect(closed.ordering_open).toBe(false);
      expect(closed.closure_message).toBe("Private event");
      expect(
        (
          await send({
            ...profile,
            version: 2,
            table_delivery: false,
            pickup: false,
          })
        ).status,
      ).toBe(400);
      await send({
        type: "zone",
        id: zone.id,
        version: zone.version,
        name: "Garden",
        name_ar: "الحديقة",
        active: false,
      });
      expect(
        (
          await api.post(
            "/hall/guest/resolve",
            { token },
            { validateStatus: () => true },
          )
        ).status,
      ).toBe(404);
      await accessDb(c)("hall_seating_zone")
        .where({ id: zone.id })
        .update({ active: true });
      await accessDb(c)("hall_qr_code")
        .where({ token })
        .update({ expires_at: new Date(Date.now() - 1000) });
      expect(
        (
          await api.post(
            "/hall/guest/resolve",
            { token },
            { validateStatus: () => true },
          )
        ).status,
      ).toBe(404);
      expect(
        isOpenAt(
          { "3": [{ open: "20:00", close: "23:00" }] },
          new Date("2026-09-09T17:00:00Z"),
        ),
      ).toBe(true);
      expect(
        isOpenAt(
          { "3": [{ open: "20:00", close: "21:00" }] },
          new Date("2026-09-09T17:00:00Z"),
        ),
      ).toBe(false);
      expect(isOpenAt({ "3": [] }, new Date("2026-09-09T17:00:00Z"))).toBe(
        false,
      );
      expect(
        (
          await accessDb(c)("hall_qr_code")
            .where({ venue_id: venue.id })
            .first()
        ).scan_count,
      ).toBe(1);
    });
  },
});
