import { test } from "node:test";
import assert from "node:assert/strict";
import { provisioningLimit } from "../../apps/backend/packages/api/src/lib/provisioning-limits.ts";

test("multi-hall capacity is uncapped unless explicitly configured", () => {
  assert.equal(provisioningLimit("HALL_MAX_ACTIVE_VENUES", {}), Infinity);
  assert.equal(provisioningLimit("HALL_MAX_VENDORS_PER_VENUE", { HALL_MAX_VENDORS_PER_VENUE: "0" }), Infinity);
  assert.equal(provisioningLimit("HALL_MAX_ACTIVE_VENUES", { HALL_MAX_ACTIVE_VENUES: "2" }), 2);
});
test("invalid capacity configuration fails closed", () => {
  for (const value of ["", "-1", "1.5", "NaN", "Infinity", "100000000000000000000"])
    assert.throws(() => provisioningLimit("HALL_MAX_ACTIVE_VENUES", { HALL_MAX_ACTIVE_VENUES: value }));
});
