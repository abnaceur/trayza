import { test } from "node:test";
import assert from "node:assert/strict";
import { restaurantBasketIssue } from "../../apps/backend/packages/api/src/lib/restaurant-basket.ts";

test("empty and single-restaurant baskets are accepted", () => {
  assert.equal(restaurantBasketIssue([]), null);
  assert.equal(
    restaurantBasketIssue([{ vendor_id: "a" }, { vendor_id: "a" }]),
    null,
  );
});
test("mixed restaurant baskets require separate checkouts", () => {
  assert.equal(
    restaurantBasketIssue([{ vendor_id: "a" }, { vendor_id: "b" }]),
    "SINGLE_RESTAURANT_REQUIRED",
  );
});
