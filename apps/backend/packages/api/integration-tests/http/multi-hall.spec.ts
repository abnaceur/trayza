import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { randomUUID } from "node:crypto";
import seed from "../../src/scripts/seed";
import { accessDb } from "../../src/lib/staff-session";
import { createHall } from "../../src/workflows/create-hall";
import { createHallVendor } from "../../src/workflows/create-hall-vendor";
import { operationalCommand } from "../../src/workflows/operational-command";
import { manageVenue } from "../../src/workflows/venue-management";
jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  testSuite: ({ api, getContainer }) => {
    it("creates a replay-safe closed draft, publishes multiple halls, and scopes catalogs without a five-vendor cap", async () => {
      const container = getContainer();
      await seed({ container } as any);
      const db = accessDb(container);
      const user = await db("user")
        .where({ email: "venue@hall.example" })
        .first();
      await db("hall_assignment").insert({
        id: `ha_${randomUUID()}`,
        actor_type: "user",
        actor_id: user.id,
        role: "platform_admin",
        created_by: "integration-test",
      });
      const principal = {
        actorType: "user",
        actorId: user.id,
        mfaVerified: true,
      };
      const data = {
        key: randomUUID(),
        name: "Independent test hall",
        name_ar: "قاعة اختبار مستقلة",
        reason: "Verify multi-hall onboarding",
      };
      const run = (mfaVerified = true) =>
        createHall(container).run({
          throwOnError: true,
          input: { ...principal, mfaVerified, data },
        });
      await expect(run(false)).rejects.toBeDefined();
      const { result: hall } = await run();
      expect((await run()).result).toEqual(hall);
      expect(hall).toMatchObject({ active: false, ordering_open: false });
      expect(
        (
          await api.get(`/hall/catalog/${hall.id}`, {
            validateStatus: () => true,
          })
        ).status,
      ).toBe(404);
      const profile = {
        type: "profile" as const,
        version: 1,
        name: data.name,
        name_ar: data.name_ar,
        address: "Test address",
        address_ar: "عنوان اختبار",
        support_email: "test@hall.test",
        tax_registration_number: "",
        ordering_open: false,
        closure_message: "Draft onboarding",
        table_delivery: true,
        pickup: true,
        hours: {},
        allowed_vat_bps: [500] as 500[],
        price_tax_mode: "included" as const,
        accent_color: "#97452d",
        logo_asset_id: null,
      };
      const configure = (ordering_open: boolean, mfaVerified = true) =>
        manageVenue(container).run({
          throwOnError: true,
          input: {
            ...principal,
            mfaVerified,
            data: {
              venue_id: hall.id,
              key: randomUUID(),
              reason: "Configure unpublished hall",
              command: { ...profile, ordering_open },
            },
          },
        });
      await expect(configure(false, false)).rejects.toBeDefined();
      await expect(configure(true)).rejects.toBeDefined();
      await configure(false);
      expect(
        (
          await api.get(`/hall/catalog/${hall.id}`, {
            validateStatus: () => true,
          })
        ).status,
      ).toBe(404);
      await operationalCommand(container).run({
        throwOnError: true,
        input: {
          ...principal,
          data: {
            venue_id: hall.id,
            key: randomUUID(),
            reason: "Publish browsing only",
            command: { action: "venue_status", active: true },
          },
        },
      });
      const vendors: string[] = [];
      for (let index = 0; index < 6; index++) {
        const { result } = await createHallVendor(container).run({
          throwOnError: true,
          input: {
            ...principal,
            data: {
              venue_id: hall.id,
              key: randomUUID(),
              reason: "Create independent restaurant",
              name: `Test restaurant ${index}`,
              name_ar: `مطعم ${index}`,
              email: `test-${index}@hall.test`,
              contract_reference: "test",
              position: index,
            },
          },
        });
        vendors.push(result.id);
      }
      const directory = (await api.get("/hall/catalog")).data.halls;
      expect(directory.map((row: any) => row.id)).toEqual(
        expect.arrayContaining([hall.id, "hall_courtyard"]),
      );
      const summary = (await api.get(`/hall/catalog/${hall.id}?summary=true`))
        .data;
      expect(summary.vendors).toHaveLength(6);
      expect(summary.items).toHaveLength(0);
      expect(summary.ordering_open).toBe(false);
      const scoped = (
        await api.get(`/hall/catalog/${hall.id}?vendor_id=${vendors[0]}`)
      ).data;
      expect(scoped.vendors.map((row: any) => row.id)).toEqual([vendors[0]]);
      const other = (
        await api.get(`/hall/catalog/hall_courtyard?vendor_id=${vendors[0]}`)
      ).data;
      expect(other.vendors).toHaveLength(0);
      expect(
        (
          await api.get(`/hall/catalog/${hall.id}?summary=anything`, {
            validateStatus: () => true,
          })
        ).status,
      ).toBe(400);
      expect(
        (await db("hall_venue_profile").where({ venue_id: hall.id }).first())
          .ordering_open,
      ).toBe(false);
    });
  },
});
