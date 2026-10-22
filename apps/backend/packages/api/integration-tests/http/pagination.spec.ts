import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import seed from "../../src/scripts/seed";
import { accessDb } from "../../src/lib/staff-session";
import { trainingOrder } from "../../src/scripts/lib/training-order";
jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    it("pages complete scoped collections, searches beyond the first page, and keeps runner orders together", async () => {
      const c = getContainer();
      await seed({ container: c } as any);
      const db = accessDb(c);
      const login = async (email: string, actor = "user") => ({ authorization: `Bearer ${(await api.post(`/auth/${actor}/emailpass`, { email, password: process.env.HALL_DEMO_PASSWORD! })).data.token}` });
      const admin = await login("venue@hall.example"), vendor = await login("ember@hall.example", "member"), outsider = await login("squeeze@hall.example", "member");
      const item = await db("hall_food_item").where({ id: "hfi_ember_signature" }).first();
      const scope = { venue_id: item.venue_id || "hall_courtyard", vendor_id: item.vendor_id };
      const get = async (route: string, params: Record<string, any> = {}, headers = admin) => (await api.get(`/hall/${route}?${new URLSearchParams(params)}`, { headers })).data;
      const serialize = (row: Record<string, any>) => Object.fromEntries(Object.entries(row).map(([key, value]) => [key, Array.isArray(value) ? JSON.stringify(value) : value]));
      await db("hall_food_item").insert(Array.from({ length: 55 }, (_, i) => serialize({ ...item, id: `hfi_page_${String(i).padStart(3, "0")}`, name: i === 54 ? "Unique 100%_ dish" : `Page dish ${i}`, name_ar: i === 54 ? "طبق مميز" : `طبق ${i}`, native_product_id: null, position: 10 })));
      const menu1 = await get("operations/menu", scope, vendor);
      expect(menu1.items).toHaveLength(24);
      expect(menu1.pagination.total).toBeGreaterThanOrEqual(56);
      const ids: string[] = [];
      for (let offset = 0; offset < menu1.pagination.total; offset += 24) {
        const page = await get("operations/menu", { ...scope, offset }, vendor);
        expect(page.items.length).toBeLessThanOrEqual(24);
        ids.push(...page.items.map((i: any) => i.id));
      }
      expect(new Set(ids).size).toBe(menu1.pagination.total);
      for (const q of ["Unique", "100%_", "مميز"]) {
        const found = await get("operations/menu", { ...scope, q }, vendor);
        expect(found.pagination.total).toBe(1);
        expect(found.items[0].id).toBe("hfi_page_054");
      }
      expect((await get("operations/menu", { ...scope, offset: 1000 }, vendor)).items).toEqual([]);
      for (const pagination of [{ limit: 0 }, { limit: 101 }, { offset: -1 }, { limit: 1.5 }]) {
        expect((await api.get(`/hall/operations/menu?${new URLSearchParams({ ...scope, ...pagination } as any)}`, { headers: vendor, validateStatus: () => true })).status).toBe(400);
      }
      expect((await api.get(`/hall/operations/menu?${new URLSearchParams(scope)}`, { headers: outsider, validateStatus: () => true })).status).toBe(403);
      const paid = await trainingOrder(c);
      const master = await db("hall_master_order").where({ id: paid.master_id }).first();
      const attempt = await db("hall_payment_attempt").where({ id: paid.attempt_id }).first();
      const cart = await db("hall_guest_cart").where({ id: master.cart_id }).first();
      const part = await db("hall_vendor_order").where({ master_id: paid.master_id }).first();
      const ticket = await db("hall_kitchen_ticket").where({ vendor_order_id: part.id }).first();
      const other = await db("hall_food_item").where({ id: "hfi_squeeze_signature" }).first();
      for (let i = 0; i < 55; i++) {
        const suffix = String(i).padStart(3, "0"), mid = `hm_page_${suffix}`, vid = `hv_page_${suffix}`;
        await db("hall_guest_cart").insert(serialize({ ...cart, id: `cart_page_${suffix}` }));
        await db("hall_payment_attempt").insert(serialize({ ...attempt, id: `attempt_page_${suffix}`, cart_id: `cart_page_${suffix}`, provider: "cashier", status: "pending", captured_at: null, external_id: null, snapshot: { ...attempt.snapshot, quote: { ...attempt.snapshot.quote, payment_method: "cashier" } } }));
        await db("hall_master_order").insert(serialize({ ...master, id: mid, number: `PAGE-${suffix}`, cart_id: `cart_page_${suffix}`, attempt_id: `attempt_page_${suffix}`, payment_method: "cashier", payment_status: "unpaid", paid_at: null, status: "PLACED" }));
        await db("hall_vendor_order").insert(serialize({ ...part, id: vid, master_id: mid, status: i % 2 ? "NEW" : "READY" }));
        await db("hall_kitchen_ticket").insert({ ...ticket, id: `ticket_page_${suffix}`, vendor_order_id: vid });
        if (i % 2 === 0) await db("hall_vendor_order").insert(serialize({ ...part, id: `${vid}_other`, master_id: mid, vendor_id: other.vendor_id, status: "READY" }));
      }
      const kitchen = await get("operations/orders", { ...scope, status: "active" }, vendor);
      expect(kitchen.orders).toHaveLength(24);
      expect(kitchen.pagination.total).toBe(56);
      expect(kitchen.totals.READY).toBe(28);
      const second = await get("operations/orders", { ...scope, offset: 24 }, vendor);
      expect(second.orders).toHaveLength(24);
      expect(second.orders.some((o: any) => kitchen.orders.some((a: any) => a.id === o.id))).toBe(false);
      const ready = await get("operations/orders", { ...scope, status: "READY", offset: 24 }, vendor);
      expect(ready.orders).toHaveLength(4);
      expect(ready.pagination.total).toBe(28);
      const cashier = await get("operations/cashier", { ...scope, status: "unpaid", q: "PAGE-054" });
      expect(cashier.orders).toHaveLength(1);
      expect(cashier.totals.unpaid).toBe(55);
      const runner1 = await get("operations/runner", { venue_id: scope.venue_id });
      const runner2 = await get("operations/runner", { venue_id: scope.venue_id, offset: 24 });
      expect(runner1.pagination.total).toBe(28);
      expect(runner1.orders).toHaveLength(48);
      expect(runner2.orders).toHaveLength(8);
      expect(new Set([...runner1.orders, ...runner2.orders].map((o: any) => o.master_id)).size).toBe(28);
      const date = new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Dubai", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date());
      const overview = await get("operations/overview", { venue_id: scope.venue_id, date, q: "PAGE-054" });
      expect(overview.orders).toHaveLength(1);
      expect(overview.pagination.total).toBe(1);
      expect(overview.metrics.orders).toBe(56);
      const finance = await get("operations/finance", { venue_id: scope.venue_id, date });
      expect(finance.orders).toHaveLength(24);
      const finance2 = await get("operations/finance", { venue_id: scope.venue_id, date, cursor: finance.next_cursor });
      expect(finance2.orders).toHaveLength(24);
      expect(finance2.orders.some((o: any) => finance.orders.some((a: any) => a.id === o.id))).toBe(false);
      for (const [route, field] of [["staff/assignments", "assignments"], ["staff/invitations", "invitations"], ["operations/devices", "devices"], ["operations/routing", "events"]]) {
        const response = await get(route, { venue_id: scope.venue_id, limit: 1 });
        expect(response[field].length).toBeLessThanOrEqual(1);
        expect(response.pagination.total).toEqual(expect.any(Number));
      }
      const bank = await get("operations/bank-settlements", { venue_id: scope.venue_id, limit: 1 });
      expect(bank.records.length).toBeLessThanOrEqual(1);
      expect(bank.pagination.records.total).toEqual(expect.any(Number));
    });
  },
});
