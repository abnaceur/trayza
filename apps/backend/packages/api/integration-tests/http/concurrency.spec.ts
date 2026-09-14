import { medusaIntegrationTestRunner } from "@medusajs/test-utils";
import seed from "../../src/scripts/seed";
import { accessDb } from "../../src/lib/staff-session";
jest.setTimeout(180000);
medusaIntegrationTestRunner({
  inApp: true,
  env: { HALL_DISABLE_DASHBOARDS: "true" },
  testSuite: ({ api, getContainer }) => {
    it("serves more concurrent carts than pooled connections and serializes repeated reads of one guest cart", async () => {
      const c = getContainer();
      await seed({ container: c } as any);
      const db = accessDb(c),
        token = (
          await db("hall_qr_code")
            .where({ table_id: "table_courtyard_12" })
            .whereNull("revoked_at")
            .first()
        ).token;
      const result = await Promise.all(
        Array.from({ length: 24 }, () =>
          api.post(
            "/hall/guest/cart",
            { action: "read", token },
            { timeout: 15000 },
          ),
        ),
      );
      expect(new Set(result.map((r) => r.data.cart.id)).size).toBe(24);
      const credential = result[0].data.issued_token;
      const same = await Promise.all(
        Array.from({ length: 16 }, () =>
          api.post(
            "/hall/guest/cart",
            { action: "read", token },
            { headers: { "x-hall-guest": credential }, timeout: 15000 },
          ),
        ),
      );
      expect(new Set(same.map((r) => r.data.cart.id))).toEqual(
        new Set([result[0].data.cart.id]),
      );
    });
  },
});
