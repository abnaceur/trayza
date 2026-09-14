import { test } from "node:test";
import assert from "node:assert/strict";
import { panelMediaAssets, panelMediaUrl } from "../../apps/backend/apps/panel-media-url.ts";
test("theme media supports local origins and relative or absolute backend proxies", () => {
  const path = "/api/media/image.webp", origin = "https://hall.example";
  assert.equal(panelMediaUrl(path, "http://127.0.0.1:29100", origin), "http://127.0.0.1:29100/hall/media/image.webp");
  assert.equal(panelMediaUrl(path, "/backend", origin), "https://hall.example/backend/hall/media/image.webp");
  assert.equal(panelMediaUrl(path, `${origin}/backend/`, origin), "https://hall.example/backend/hall/media/image.webp");
  assert.equal(panelMediaUrl(path, "", origin), "https://hall.example/hall/media/image.webp");
});
test("missing or malformed theme assets cannot crash page rendering", () => {
  assert.deepEqual(panelMediaAssets(null, "/backend", "https://hall.example"), []);
  assert.deepEqual(panelMediaAssets([null, {}, { id: "old", url: null }, { id: "unsafe", url: "javascript:alert(1)" }, { id: "valid", url: "/api/media/image.webp" }], "/backend", "https://hall.example"), [{ id: "valid", url: "https://hall.example/backend/hall/media/image.webp" }]);
  assert.equal(panelMediaUrl("/api/media/image.webp", "http://[", "https://hall.example"), null);
});
