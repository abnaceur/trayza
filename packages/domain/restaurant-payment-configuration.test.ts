import { test } from "node:test";
import assert from "node:assert/strict";
import { restaurantPaymentConfiguration } from "../../apps/backend/packages/api/src/lib/payments/restaurant-configuration.ts";

const fakeDb = (rows: any[]) =>
  (() => {
    let result = rows;
    const query = {
      where(values: any) {
        result = result.filter((row) =>
          Object.entries(values).every(([key, value]) => row[key] === value),
        );
        return query;
      },
      whereNull(key: string) {
        result = result.filter((row) => row[key] == null);
        return query;
      },
      async first() {
        return result[0];
      },
    };
    return query;
  }) as any;
const restaurant = {
  id: "config-a",
  venue_id: "mall",
  vendor_id: "a",
  active: true,
  provider: "tap",
  mode: "test",
};
test("restaurant lookup selects its own account only", async () => {
  assert.equal(
    (await restaurantPaymentConfiguration(fakeDb([restaurant]), "mall", "a"))
      ?.id,
    "config-a",
  );
  assert.equal(
    await restaurantPaymentConfiguration(fakeDb([restaurant]), "mall", "b"),
    undefined,
  );
  assert.equal(
    await restaurantPaymentConfiguration(
      fakeDb([restaurant]),
      "another-mall",
      "a",
    ),
    undefined,
  );
});
test("real hall accounts and inactive restaurant accounts are never fallbacks", async () => {
  const rows = [
    { ...restaurant, vendor_id: null, mode: "live" },
    { ...restaurant, active: false },
  ];
  assert.equal(
    await restaurantPaymentConfiguration(fakeDb(rows), "mall", "a"),
    undefined,
  );
});
test("training fallback cannot override a connected restaurant", async () => {
  const training = {
    ...restaurant,
    id: "training",
    vendor_id: null,
    provider: "mock",
  };
  assert.equal(
    (
      await restaurantPaymentConfiguration(
        fakeDb([training, restaurant]),
        "mall",
        "a",
      )
    )?.id,
    "config-a",
  );
  assert.equal(
    (await restaurantPaymentConfiguration(fakeDb([training]), "mall", "b"))?.id,
    "training",
  );
});
