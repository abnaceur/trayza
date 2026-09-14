import test from "node:test";
import assert from "node:assert/strict";
import {
  masterState,
  validateTransition,
} from "../../apps/backend/packages/api/src/lib/order-state.ts";
import { payloadHash } from "../../apps/backend/packages/api/src/lib/canonical-json.ts";
test("fulfillment transitions preserve mode and independent kitchen progress", () => {
  assert.equal(masterState(["NEW", "NEW"]), "PAID");
  assert.equal(masterState(["PREPARING", "READY"]), "PARTIALLY_READY");
  assert.equal(masterState(["DELIVERED", "CANCELLED"]), "PARTIALLY_CANCELLED");
  assert.equal(masterState(["REJECTED", "CANCELLED"]), "CANCELLED");
  assert.equal(masterState(["DELIVERED", "DELIVERED"]), "COMPLETED");
  assert.throws(() => validateTransition("NEW", "DELIVERED", "table_delivery"));
  assert.throws(() =>
    validateTransition("READY", "COLLECTED", "table_delivery"),
  );
  assert.throws(() =>
    validateTransition("READY", "OUT_FOR_TABLE_DELIVERY", "pickup"),
  );
  assert.doesNotThrow(() =>
    validateTransition("READY", "OUT_FOR_TABLE_DELIVERY", "table_delivery"),
  );
});
test("quote hashes survive JSONB key reordering while retaining array semantics", () => {
  assert.equal(
    payloadHash({ b: 2, a: { z: 1, y: 2 } }),
    payloadHash({ a: { y: 2, z: 1 }, b: 2 }),
  );
  assert.notEqual(payloadHash({ a: [1, 2] }), payloadHash({ a: [2, 1] }));
});
