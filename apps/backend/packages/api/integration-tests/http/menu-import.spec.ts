import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { randomUUID } from "node:crypto";
import seed from "../../src/scripts/seed";
import { accessDb } from "../../src/lib/staff-session";

jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  testSuite: ({ api, getContainer }) => {
    it("reviews unpriced references atomically, rejects stale and foreign references, and replays without duplicates", async () => {
      const container = getContainer();
      await seed({ container } as any);
      const db = accessDb(container);
      const token = (
        await api.post("/auth/member/emailpass", {
          email: "ember@hall.example",
          password: process.env.HALL_DEMO_PASSWORD!,
        })
      ).data.token;
      const headers = { authorization: `Bearer ${token}` };
      const vendor = (await api.get("/hall/staff/access", { headers })).data
        .vendors[0];
      const scope = { venue_id: vendor.venue_id, vendor_id: vendor.id };
      const query = new URLSearchParams(scope).toString();
      const menu = () => api.get(`/hall/operations/menu?${query}`, { headers });
      const initial = (await menu()).data;
      const ids = [0, 1, 2].map(() => `hmi_${randomUUID()}`);
      const other = await db("hall_vendor").whereNot({ id: vendor.id }).first();
      await db("hall_menu_import").insert(
        ids.map((id, index) => ({
          id,
          ...scope,
          vendor_id: index === 2 ? other.id : vendor.id,
          name: `Unverified test dish ${index}`,
          category: "Test",
          source_url: "https://example.invalid/menu",
          source_branch: "Test fixture",
        })),
      );
      const item = {
        category_id: initial.categories[0].id,
        name: "Verified test dish",
        name_ar: "طبق اختبار",
        description: "",
        description_ar: "",
        price_fils: 1250,
        vat_bps: 500,
        price_includes_vat: true,
        image_id: null,
        modifiers: [],
        allergens: [],
        dietary: [],
        available: false,
        active: true,
        position: 0,
      };
      const send = (command: any, key = randomUUID()) =>
        api.post(
          "/hall/operations/menu",
          {
            ...scope,
            key,
            reason: "Isolated import review regression",
            command,
          },
          { headers, validateStatus: () => true },
        );
      const command = {
        type: "item",
        import_id: ids[0],
        import_version: 1,
        item,
      };
      expect(
        (await send({ ...command, item: { ...item, price_fils: null } }))
          .status,
      ).toBe(400);
      expect((await send({ ...command, import_id: ids[2] })).status).toBe(409);
      expect((await send({ ...command, import_version: 2 })).status).toBe(409);
      expect((await menu()).data.items).toHaveLength(initial.items.length);
      const key = randomUUID();
      const saved = await send(command, key);
      expect(saved.status).toBe(200);
      expect((await send(command, key)).data).toEqual(saved.data);
      expect((await send(command)).status).toBe(409);
      expect((await menu()).data.items).toHaveLength(initial.items.length + 1);
      expect(
        await db("hall_menu_import").where({ id: ids[0] }).first(),
      ).toMatchObject({
        status: "imported",
        item_id: saved.data.id,
        version: 2,
      });
      const dismiss = { type: "import_dismiss", id: ids[1], version: 1 };
      const dismissKey = randomUUID();
      expect((await send(dismiss, dismissKey)).status).toBe(200);
      expect((await send(dismiss, dismissKey)).status).toBe(200);
      expect((await send(dismiss)).status).toBe(409);
      expect((await send({ ...dismiss, id: ids[2] })).status).toBe(409);
      const catalog = (
        await api.get(`/hall/catalog/${vendor.venue_id}?vendor_id=${vendor.id}`)
      ).data;
      expect(catalog.references).toHaveLength(0);
      expect(
        await db("hall_food_item").where({ id: saved.data.id }).first(),
      ).toMatchObject({ price_fils: 1250, available: false });
    });
  },
});
