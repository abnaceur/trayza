import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import { randomUUID } from "node:crypto";
import { accessDb } from "../../src/lib/staff-session";
import seed from "../../src/scripts/seed";
jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    const fixture = async () => {
      const c = getContainer();
      await seed({ container: c } as any);
      const db = accessDb(c),
        token = (
          await db("hall_qr_code")
            .where({ table_id: "table_courtyard_12" })
            .whereNull("revoked_at")
            .first()
        ).token,
        otherToken = (
          await db("hall_qr_code")
            .where({ table_id: "table_courtyard_13" })
            .whereNull("revoked_at")
            .first()
        ).token;
      const boot = (
          await api.post("/hall/guest/cart", { action: "read", token })
        ).data,
        headers = { "x-hall-guest": boot.issued_token };
      const read = async () =>
        (
          await api.post(
            "/hall/guest/cart",
            { action: "read", token },
            { headers },
          )
        ).data;
      const send = (data: any, as = headers) =>
        api.post(
          "/hall/guest/cart",
          { token, ...data },
          { headers: as, validateStatus: () => true },
        );
      const line = (id: string, extras = false) => ({
        line_id: randomUUID(),
        item_id: `hfi_${id}_signature`,
        quantity: 1,
        selected: {
          size: ["regular"],
          ...(extras ? { extras: ["cheese"] } : {}),
        },
        notes: id === "ember" ? "No onions" : "",
      });
      return { c, db, token, otherToken, boot, headers, read, send, line };
    };
    it("persists a single-restaurant basket and rejects mixed merchants, tampering and stale edits", async () => {
      const { db, boot, read, send, line } = await fixture(),
        items = [line("ember", true)],
        key = randomUUID(),
        command = {
          action: "replace",
          cart_id: boot.cart.id,
          version: boot.cart.version,
          key,
          items,
          fulfillment: "table_delivery",
        };
      expect(
        (await send({ ...command, items: [{ ...items[0], price_fils: 1 }] }))
          .status,
      ).toBe(400);
      expect(
        (await send({ ...command, items: [{ ...items[0], selected: {} }] }))
          .status,
      ).toBe(409);
      const mixed = await send({ ...command, items: [...items, line("crumb")] });
      expect(mixed.status).toBe(400);
      expect(mixed.data.message).toContain("SINGLE_RESTAURANT_REQUIRED");
      const responses = await Promise.all([send(command), send(command)]);
      expect(responses.map((r) => r.status)).toEqual([200, 200]);
      expect(responses[0].data.cart.version).toBe(2);
      expect(responses[1].data.cart.version).toBe(2);
      const recovered = await read();
      expect(recovered.issued_token).toBeNull();
      expect(recovered.cart.items).toHaveLength(1);
      expect(recovered.cart.quote.vendors).toHaveLength(1);
      expect(recovered.cart.quote).toMatchObject({
        total_fils: 4600,
        vat_fils: 219,
        subtotal_fils: 4381,
        valid: true,
        eta_difference: false,
      });
      expect(recovered.cart.quote.lines[0].notes).toBe("No onions");
      expect(
        (await send({ ...command, key: randomUUID(), items: [] })).status,
      ).toBe(409);
      expect((await send({ ...command, items: [] })).status).toBe(409);
      expect(
        await db("hall_cart_command").where({ cart_id: boot.cart.id }),
      ).toHaveLength(1);
      expect(await db("order").whereNull("deleted_at")).toHaveLength(0);
    });
    it("isolates guest credentials and tables, expires visits, and invalidates revoked QR entry", async () => {
      const { db, token, otherToken, boot, headers, send, line } =
        await fixture();
      const outsider = (
        await api.post("/hall/guest/cart", { action: "read", token })
      ).data;
      expect(outsider.cart.id).not.toBe(boot.cart.id);
      const command = {
        action: "replace",
        cart_id: boot.cart.id,
        version: 1,
        key: randomUUID(),
        items: [line("ember")],
        fulfillment: "table_delivery",
      };
      expect(
        (await send(command, { "x-hall-guest": outsider.issued_token })).status,
      ).toBe(401);
      expect((await send({ ...command, token: otherToken })).status).toBe(401);
      expect((await send(command, {} as any)).status).toBe(401);
      const other = (
        await api.post(
          "/hall/guest/cart",
          { action: "read", token: otherToken },
          { headers },
        )
      ).data;
      expect(other.table.label).toBe("Table 13");
      expect(other.cart.items).toEqual([]);
      await db("hall_guest_session")
        .where({
          id: (await db("hall_guest_cart").where({ id: boot.cart.id }).first())
            .session_id,
        })
        .update({ expires_at: new Date(Date.now() - 1000) });
      expect((await send(command)).status).toBe(401);
      await db("hall_qr_code")
        .where({ token })
        .update({ revoked_at: new Date() });
      expect(
        (
          await api.post(
            "/hall/guest/cart",
            { action: "read", token },
            { headers, validateStatus: () => true },
          )
        ).status,
      ).toBe(404);
    });
    it("revalidates current prices before preparation and lets a guest remove unavailable lines incrementally", async () => {
      const { db, boot, send, line, read } = await fixture(),
        items = [line("ember"), line("ember"), line("ember")];
      let view = (
        await send({
          action: "replace",
          cart_id: boot.cart.id,
          version: 1,
          key: randomUUID(),
          items,
          fulfillment: "table_delivery",
        })
      ).data;
      const prepare = {
        action: "prepare",
        cart_id: boot.cart.id,
        version: view.cart.version,
        key: randomUUID(),
        quote_hash: view.cart.quote.quote_hash,
        contact: { name: "Guest", phone: "", email: "" },
        locale: "ar",
        accept_terms: true,
      };
      await db("hall_food_item")
        .where({ id: "hfi_ember_signature" })
        .update({ price_fils: 4300, version: 2 });
      expect((await send(prepare)).status).toBe(409);
      view = await read();
      expect(view.cart.quote).toMatchObject({
        changed: true,
        total_fils: 12900,
      });
      expect(
        (
          await send({
            ...prepare,
            key: randomUUID(),
            quote_hash: view.cart.quote.quote_hash,
            accept_terms: false,
          })
        ).status,
      ).toBe(400);
      const prepared = await send({
        ...prepare,
        key: randomUUID(),
        quote_hash: view.cart.quote.quote_hash,
      });
      expect(prepared.status).toBe(200);
      expect(prepared.data.cart.prepared).toBe(true);
      expect(prepared.data.cart.locale).toBe("ar");
      await db("hall_food_item")
        .whereIn("id", ["hfi_ember_signature", "hfi_squeeze_signature"])
        .update({ available: false });
      view = await read();
      expect(view.cart.prepared).toBe(false);
      expect(view.cart.quote.valid).toBe(false);
      const removed = await send({
        action: "replace",
        cart_id: boot.cart.id,
        version: view.cart.version,
        key: randomUUID(),
        items: items.slice(1),
        fulfillment: "table_delivery",
      });
      expect(removed.status).toBe(200);
      expect(removed.data.cart.items).toHaveLength(2);
      expect(removed.data.cart.quote.valid).toBe(false);
      await db("hall_food_item").where({ id: "hfi_ember_signature" }).update({ available: true });
      const final = await send({
        action: "replace",
        cart_id: boot.cart.id,
        version: removed.data.cart.version,
        key: randomUUID(),
        items: items.slice(2),
        fulfillment: "table_delivery",
      });
      expect(final.status).toBe(200);
      expect(final.data.cart.quote.valid).toBe(true);
      expect(final.data.cart.quote.total_fils).toBe(4300);
    });
    it("rejects incompatible fulfillment and handles required sold-out options and closed kitchens", async () => {
      const { db, boot, line, send } = await fixture();
      const drink = await db("hall_food_item")
        .where({ id: "hfi_squeeze_signature" })
        .first();
      await db("hall_vendor_menu")
        .where({ vendor_id: drink.vendor_id })
        .update({ table_delivery: false, pickup: true });
      const command = {
        action: "replace",
        cart_id: boot.cart.id,
        version: 1,
        key: randomUUID(),
        items: [line("squeeze")],
        fulfillment: "table_delivery",
      };
      expect((await send(command)).status).toBe(409);
      const pickup = await send({
        ...command,
        key: randomUUID(),
        fulfillment: "pickup",
      });
      expect(pickup.status).toBe(200);
      expect(pickup.data.cart.fulfillment).toBe("pickup");
      await db("hall_vendor_menu")
        .where({ vendor_id: drink.vendor_id })
        .update({ closed: true });
      expect(
        (
          await send({
            ...command,
            version: 2,
            key: randomUUID(),
            items: [{ ...line("squeeze"), quantity: 2 }],
            fulfillment: "pickup",
          })
        ).status,
      ).toBe(409);
      const burger = await db("hall_food_item")
        .where({ id: "hfi_ember_signature" })
        .first();
      await db("hall_food_item")
        .where({ id: burger.id })
        .update({
          modifiers: JSON.stringify(
            burger.modifiers.map((g: any) => ({
              ...g,
              options: g.options.map((o: any) => ({ ...o, available: false })),
            })),
          ),
        });
      expect(
        (
          await send({
            ...command,
            version: 2,
            key: randomUUID(),
            items: [line("ember")],
            fulfillment: "pickup",
          })
        ).status,
      ).toBe(409);
    });
  },
});
