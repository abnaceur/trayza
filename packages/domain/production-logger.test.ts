import { test } from "node:test";
import assert from "node:assert/strict";
import { productionLogger } from "../../apps/backend/packages/api/src/lib/production-logger.ts";
test("runtime logs omit arbitrary SQL, guest details, keys and stacks", () => {
  const lines: string[] = [];
  const logger = productionLogger((line) => lines.push(line));
  const privateText =
    "guest@example.test Bearer private-token SELECT guest_name FROM hall_guest_cart";
  logger.error(new Error(privateText));
  logger.info(privateText);
  logger.http("/track/private-capability");
  logger.log({ password: "private" });
  assert.equal(lines.length, 3);
  for (const line of lines) {
    const value = JSON.parse(line);
    assert.match(value.diagnostic_id, /^[a-f\d]{16}$/);
    assert.equal(line.includes("private"), false);
    assert.equal(line.includes("guest"), false);
  }
});
