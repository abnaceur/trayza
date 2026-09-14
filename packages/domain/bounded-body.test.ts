import { test } from "node:test";
import assert from "node:assert/strict";
import { boundedBody } from "../../apps/customer-web/lib/bounded-body.ts";
test("stream bounds count UTF-8 bytes and cancel oversize and slow bodies", async () => {
  const request = (text: string) =>
    new Request("https://hall.example", { method: "POST", body: text });
  assert.equal(await boundedBody(request("مرحبا"), 10), "مرحبا");
  await assert.rejects(boundedBody(request("مرحبا"), 9), /REQUEST_TOO_LARGE/);
  let cancelled = false;
  const slow = new Request("https://hall.example", {
    method: "POST",
    duplex: "half",
    body: new ReadableStream({
      cancel() {
        cancelled = true;
      },
    }),
  } as RequestInit);
  await assert.rejects(boundedBody(slow, 100, 10), /REQUEST_TIMEOUT/);
  assert.equal(cancelled, true);
});
