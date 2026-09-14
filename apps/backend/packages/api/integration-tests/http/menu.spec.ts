import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { Modules } from "@medusajs/framework/utils";
import { randomUUID } from "node:crypto";
import sharp from "sharp";
import seed from "../../src/scripts/seed";
import { accessDb } from "../../src/lib/staff-session";
import { isOpenAt } from "../../src/lib/venue-schema";
import { itemSchema, priceFoodSelection } from "../../src/lib/menu-schema";
import { menuReviewSnapshot } from "../../src/lib/menu-review";
import HallAccessService from "../../src/modules/hall-access/service";
import { HALL_ACCESS } from "../../src/modules/hall-access";
jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    const fixture = async () => {
      const c = getContainer();
      await seed({ container: c } as any);
      const db = accessDb(c),
        password = process.env.HALL_DEMO_PASSWORD!;
      const login = async (email: string, actor = "member") => ({
        authorization: `Bearer ${(await api.post(`/auth/${actor}/emailpass`, { email, password })).data.token}`,
      });
      const headers = await login("ember@hall.example"),
        otherHeaders = await login("squeeze@hall.example"),
        item = await db("hall_food_item")
          .where({ id: "hfi_ember_signature" })
          .first(),
        vendor = await db("hall_vendor").where({ id: item.vendor_id }).first(),
        other = await db("hall_food_item")
          .where({ id: "hfi_squeeze_signature" })
          .first();
      const send = (command: any, as = headers, key = randomUUID()) =>
        api.post(
          "/hall/operations/menu",
          {
            venue_id: vendor.venue_id,
            vendor_id: vendor.id,
            key,
            reason: "Menu integration verification",
            command,
          },
          { headers: as, validateStatus: () => true },
        );
      const read = () =>
        api.get(
          `/hall/operations/menu?venue_id=${vendor.venue_id}&vendor_id=${vendor.id}`,
          { headers },
        );
      const token = (
        await db("hall_qr_code")
          .where({ table_id: "table_courtyard_12" })
          .first()
      ).token;
      return {
        c,
        db,
        headers,
        otherHeaders,
        item,
        vendor,
        other,
        send,
        read,
        token,
        login,
        password,
      };
    };
    it("publishes scoped appearance separately from draft, menu approval and prices", async () => {
      const { db, vendor, other, send, read, otherHeaders } = await fixture();
      const profile = (await read()).data.profile;
      const before = await menuReviewSnapshot(db, vendor.id);
      const appearance = { theme: "street", accent_color: "#a32920", logo_id: null, cover_id: null };
      const command = { type: "appearance", version: profile.version, appearance, publish: false, image_rights: false };
      expect((await send(command, otherHeaders)).status).toBe(403);
      expect((await send({ ...command, appearance: { ...appearance, theme: "unknown" } })).status).toBe(400);
      expect((await send({ ...command, appearance: { ...appearance, accent_color: "#ffffff" } })).status).toBe(400);
      expect((await send({ ...command, publish: true })).status).toBe(400);
      expect((await send({ ...command, appearance: { ...appearance, cover_id: other.image_id || "foreign_asset" } })).status).toBe(400);
      const key = randomUUID();
      const saved = await send(command, undefined, key);
      expect(saved.status).toBe(200);
      expect((await send(command, undefined, key)).data).toEqual(saved.data);
      let current = (await read()).data.profile;
      expect(current.appearance_draft.theme).toBe("street");
      expect(current.appearance).toEqual(profile.appearance);
      expect((await send({ ...command, publish: true, image_rights: true })).status).toBe(409);
      expect((await send({ ...command, version: current.version, publish: true, image_rights: true })).status).toBe(200);
      current = (await read()).data.profile;
      expect(current.appearance.theme).toBe("street");
      expect((await menuReviewSnapshot(db, vendor.id)).hash).toBe(before.hash);
      const catalog = (await api.get(`/hall/catalog/${vendor.venue_id}`)).data;
      expect(catalog.vendors.find((v: any) => v.id === vendor.id).theme).toBe("street");
      expect(JSON.stringify(catalog)).not.toContain("appearance_draft");
    });
    const editable = (row: any) =>
      itemSchema.parse(
        Object.fromEntries(
          Object.keys(itemSchema.shape)
            .filter((key) => key in row)
            .map((key) => [key, row[key]]),
        ),
      );
    it("enforces vendor catalog ownership, required modifiers, integer prices and versioned publication", async () => {
      const {
        db,
        item,
        vendor,
        other,
        send,
        read,
        otherHeaders,
        token,
        login,
      } = await fixture();
      const input = editable(item);
      expect(() => priceFoodSelection(input, {}, 1)).toThrow(
        "MODIFIER_SELECTION_REQUIRED",
      );
      expect(() =>
        priceFoodSelection(input, { size: ["regular", "large"] }, 1),
      ).toThrow();
      expect(() =>
        priceFoodSelection(
          input,
          { size: ["regular"], extras: ["cheese", "cheese"] },
          1,
        ),
      ).toThrow();
      expect(() =>
        priceFoodSelection(input, { size: ["regular"], unknown: [] }, 1),
      ).toThrow();
      expect(
        priceFoodSelection(input, { size: ["large"], extras: ["cheese"] }, 2),
      ).toEqual({
        unit_fils: 5200,
        quantity: 2,
        subtotal_fils: 9905,
        vat_fils: 495,
        total_fils: 10400,
      });
      expect(
        priceFoodSelection(
          {
            ...input,
            price_fils: 101,
            modifiers: [],
            price_includes_vat: false,
          },
          {},
          1,
        ),
      ).toEqual({
        unit_fils: 101,
        quantity: 1,
        subtotal_fils: 101,
        vat_fils: 5,
        total_fils: 106,
      });
      expect(
        (await send({ type: "item", item: { ...input, price_fils: 100.5 } }))
          .status,
      ).toBe(400);
      expect(
        (
          await send({
            type: "item",
            item: { ...input, category_id: other.category_id },
          })
        ).status,
      ).toBe(400);
      expect(
        (await send({ type: "item", item: input }, otherHeaders)).status,
      ).toBe(403);
      const venueHeaders = await login("venue@hall.example", "user");
      const venueView = (
        await api.get(`/hall/operations/venue?venue_id=${vendor.venue_id}`, {
          headers: venueHeaders,
        })
      ).data;
      const profileFields = [
        "version",
        "name_ar",
        "address",
        "address_ar",
        "support_email",
        "tax_registration_number",
        "ordering_open",
        "closure_message",
        "table_delivery",
        "pickup",
        "hours",
        "price_tax_mode",
      ];
      const policyChange = {
        type: "profile",
        name: venueView.venue.name,
        ...Object.fromEntries(
          profileFields.map((k) => [k, venueView.profile[k]]),
        ),
        allowed_vat_bps: [0],
      };
      expect(
        (
          await api.post(
            "/hall/operations/venue",
            {
              venue_id: vendor.venue_id,
              key: randomUUID(),
              reason: "Reject incompatible tax policy",
              command: policyChange,
            },
            { headers: venueHeaders, validateStatus: () => true },
          )
        ).status,
      ).toBe(409);
      await db("hall_venue_profile")
        .where({ venue_id: vendor.venue_id })
        .update({
          allowed_vat_bps: JSON.stringify([500]),
          price_tax_mode: "included",
        });
      expect(
        (await send({ type: "item", item: { ...input, vat_bps: 0 } })).status,
      ).toBe(400);
      expect(
        (
          await send({
            type: "item",
            item: { ...input, price_includes_vat: false },
          })
        ).status,
      ).toBe(400);
      expect(
        isOpenAt({}, new Date("2026-09-09T21:00:00Z"), ["2026-09-10"]),
      ).toBe(false);
      const key = randomUUID(),
        command = {
          type: "item",
          item: { ...input, name: "Updated burger", name_ar: "برغر محدث" },
        };
      const concurrent = await Promise.all([
        send(command, undefined, key),
        send(command, undefined, key),
      ]);
      expect(concurrent.map((r) => r.status)).toEqual([200, 200]);
      expect(concurrent[0].data).toEqual(concurrent[1].data);
      expect((await send(command)).status).toBe(409);
      const menu = (await api.post("/hall/guest/menu", { token })).data;
      expect(menu.vendors).toHaveLength(4);
      expect(menu.items.find((i: any) => i.id === item.id).name).toBe(
        "Updated burger",
      );
      expect(menu.items[0]).not.toHaveProperty("native_product_id");
      const category = (await read()).data.categories[0];
      expect(
        (
          await send({
            type: "category",
            id: category.id,
            version: category.version,
            name: category.name,
            name_ar: category.name_ar,
            position: 0,
            active: false,
          })
        ).status,
      ).toBe(200);
      expect(
        (await api.post("/hall/guest/menu", { token })).data.items.some(
          (i: any) => i.vendor_id === vendor.id,
        ),
      ).toBe(false);
      const audits = await db("hall_operation_audit").where({
        target_id: item.id,
      });
      expect(audits).toHaveLength(1);
    });
    it("allows kitchen availability and expiring service overrides while denying menu-price edits", async () => {
      const { c, db, item, vendor, send, read, token, login, password } =
          await fixture(),
        hall = c.resolve<HallAccessService>(HALL_ACCESS),
        auth = c.resolve(Modules.AUTH);
      const user = await c
        .resolve(Modules.USER)
        .createUsers({ email: `chef-${randomUUID()}@hall.example` });
      const reg = await auth.register("emailpass", {
        body: { email: user.email, password },
      });
      await auth.updateAuthIdentities({
        id: reg.authIdentity!.id,
        app_metadata: { user_id: user.id },
      });
      await hall.createHallAssignments({
        actor_type: "user",
        actor_id: user.id,
        role: "kitchen_operator",
        venue_id: vendor.venue_id,
        vendor_id: vendor.id,
        created_by: "test",
      });
      const chef = await login(user.email, "user");
      expect(
        (await send({ type: "item", item: editable(item) }, chef)).status,
      ).toBe(403);
      expect(
        (
          await send(
            {
              type: "availability",
              id: item.id,
              version: item.version,
              available: false,
            },
            chef,
          )
        ).status,
      ).toBe(200);
      expect(
        (await api.post("/hall/guest/menu", { token })).data.items.find(
          (i: any) => i.id === item.id,
        ).available,
      ).toBe(false);
      const p = (await read()).data.profile;
      expect(
        (
          await send(
            {
              type: "service",
              version: p.version,
              closed: false,
              paused_until: new Date(Date.now() + 60000).toISOString(),
              pause_reason: "Busy service",
              temporary_prep_minutes: 30,
              temporary_prep_until: new Date(Date.now() + 60000).toISOString(),
            },
            chef,
          )
        ).status,
      ).toBe(200);
      let publicVendor = (
        await api.post("/hall/guest/menu", { token })
      ).data.vendors.find((v: any) => v.id === vendor.id);
      expect(publicVendor).toMatchObject({
        status: "busy",
        accepting_orders: false,
        prep_minutes: 30,
      });
      await db("hall_vendor_menu")
        .where({ vendor_id: vendor.id })
        .update({
          paused_until: new Date(Date.now() - 1000),
          temporary_prep_until: new Date(Date.now() - 1000),
        });
      publicVendor = (
        await api.post("/hall/guest/menu", { token })
      ).data.vendors.find((v: any) => v.id === vendor.id);
      expect(publicVendor).toMatchObject({
        status: "open",
        accepting_orders: true,
        prep_minutes: 18,
      });
    });
    it("re-encodes and deduplicates owned images, refuses unsafe formats and foreign asset assignment", async () => {
      const { headers, otherHeaders, vendor, item, send, db } = await fixture();
      const image = await sharp({
        create: { width: 60, height: 40, channels: 3, background: "#97452d" },
      })
        .png()
        .toBuffer();
      const upload = (base64: string, as = headers) =>
        api.post(
          "/hall/operations/menu-image",
          {
            venue_id: vendor.venue_id,
            vendor_id: vendor.id,
            base64,
            shape: "landscape",
            position: "centre",
          },
          { headers: as, validateStatus: () => true },
        );
      expect(
        (
          await upload(
            Buffer.from('<svg xmlns="http://www.w3.org/2000/svg"/>').toString(
              "base64",
            ),
          )
        ).status,
      ).toBe(400);
      expect(
        (await upload(image.toString("base64"), otherHeaders)).status,
      ).toBe(403);
      const a = await upload(image.toString("base64")),
        b = await upload(image.toString("base64"));
      expect(a.status).toBe(201);
      expect(b.data.id).toBe(a.data.id);
      const asset = await db("hall_food_asset")
        .where({ id: a.data.id })
        .first();
      expect(asset.storage_key).toMatch(/^[a-f0-9-]+\.webp$/);
      const response = await api.get(`/hall/media/${asset.storage_key}`, {
        responseType: "arraybuffer",
      });
      expect(response.headers["content-type"]).toBe("image/webp");
      expect((await sharp(Buffer.from(response.data)).metadata()).format).toBe(
        "webp",
      );
      expect(
        (
          await send({
            type: "item",
            item: { ...editable(item), image_id: a.data.id },
          })
        ).status,
      ).toBe(200);
      const foreign = await db("hall_food_item")
        .where({ id: "hfi_squeeze_signature" })
        .first();
      expect(
        (
          await api.post(
            "/hall/operations/menu",
            {
              venue_id: vendor.venue_id,
              vendor_id: foreign.vendor_id,
              key: randomUUID(),
              reason: "Cross-vendor image test",
              command: {
                type: "item",
                item: { ...editable(foreign), image_id: a.data.id },
              },
            },
            { headers: otherHeaders, validateStatus: () => true },
          )
        ).status,
      ).toBe(400);
    });
  },
});
