import { test } from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import {
  verifyZiinaSignature,
  verifyZiinaPayment,
  ziinaCheckoutUrl,
} from "../../apps/backend/packages/api/src/lib/payments/ziina-protocol.ts";

const id = "3fa85f64-5717-4562-b3fc-2c963f66afa6";
const payment = {
  id,
  account_id: "restaurant-a",
  amount: 1050,
  currency_code: "AED",
  status: "completed",
  tip_amount: 0,
};
const expected = {
  account_id: "restaurant-a",
  external_id: id,
  amount_fils: 1050,
};
test("Ziina verifies exact restaurant, intent, currency and minor-unit amount", () => {
  assert.equal(verifyZiinaPayment(payment, expected), "captured");
  for (const change of [
    { account_id: "restaurant-b" },
    { amount: 10.5 },
    { amount: 1051 },
    { currency_code: "USD" },
    { tip_amount: 100 },
    { id: "other" },
    { status: "unknown" },
  ])
    assert.throws(() =>
      verifyZiinaPayment({ ...payment, ...change }, expected),
    );
});
test("Ziina pending and failed payments are never reported captured", () => {
  for (const status of [
    "requires_payment_instrument",
    "requires_user_action",
    "pending",
  ])
    assert.equal(
      verifyZiinaPayment({ ...payment, status }, expected),
      "pending",
    );
  assert.equal(
    verifyZiinaPayment({ ...payment, status: "failed" }, expected),
    "failed",
  );
  assert.equal(
    verifyZiinaPayment({ ...payment, status: "canceled" }, expected),
    "cancelled",
  );
});
test("Ziina HMAC authenticates exact raw bytes and rejects unsigned/modified events", () => {
  const raw = Buffer.from(JSON.stringify(payment));
  const signature = createHmac("sha256", "test-webhook-secret")
    .update(raw)
    .digest("hex");
  verifyZiinaSignature(raw, signature, "test-webhook-secret");
  assert.throws(() =>
    verifyZiinaSignature(
      Buffer.concat([raw, Buffer.from(" ")]),
      signature,
      "test-webhook-secret",
    ),
  );
  assert.throws(() =>
    verifyZiinaSignature(raw, undefined, "test-webhook-secret"),
  );
  assert.throws(() => verifyZiinaSignature(raw, signature, "other-secret"));
});
test("Ziina checkout redirects stay on HTTPS provider hosts", () => {
  assert.equal(
    ziinaCheckoutUrl("https://pay.ziina.com/test"),
    "https://pay.ziina.com/test",
  );
  for (const url of [
    "http://pay.ziina.com/test",
    "https://ziina.com.attacker.test",
    "https://user@ziina.com",
    "javascript:alert(1)",
  ])
    assert.throws(() => ziinaCheckoutUrl(url));
});
