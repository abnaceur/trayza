import { test } from "node:test";
import assert from "node:assert/strict";
import { restaurantPaymentReady as ready } from "../../apps/backend/packages/api/src/lib/payments/catalog-readiness.ts";
test("production menus require their own active live supported merchant", () => {
  assert.equal(ready([], "a", "production", true), false);
  assert.equal(ready([{ vendor_id: null, provider: "tap", mode: "live" }], "a", "production", false), false);
  assert.equal(ready([{ vendor_id: "b", provider: "tap", mode: "live" }], "a", "production", false), false);
  assert.equal(ready([{ vendor_id: "a", provider: "tap", mode: "test" }], "a", "production", false), false);
  assert.equal(ready([{ vendor_id: "a", provider: "mock", mode: "test" }], "a", "production", true), false);
  assert.equal(ready([{ vendor_id: "a", provider: "tap", mode: "live" }], "a", "production", false), true);
});
test("development fallback is explicit and never crosses merchant accounts", () => {
  assert.equal(ready([], "a", "development", true), true);
  assert.equal(ready([], "a", "development", false), false);
  assert.equal(ready([{ vendor_id: "b", provider: "tap", mode: "test" }], "a", "test", true), false);
});
