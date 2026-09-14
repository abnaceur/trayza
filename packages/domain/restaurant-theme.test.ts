import { test } from "node:test";
import assert from "node:assert/strict";
import {
  restaurantThemes,
  readableAccent,
  themeTokens,
} from "../../apps/backend/packages/api/src/lib/restaurant-theme.ts";
test("all restaurant themes have readable white labels and stable tokens", () => {
  assert.equal(Object.keys(restaurantThemes).length, 4);
  for (const [id, theme] of Object.entries(restaurantThemes)) {
    assert.equal(readableAccent(theme.accent), true);
    assert.equal(themeTokens(id)["--restaurant-accent"], theme.accent);
  }
  assert.equal(readableAccent("#ffffff"), false);
  assert.equal(readableAccent("red; background:url(evil)"), false);
  assert.equal(
    themeTokens("unknown", "#ffffff")["--restaurant-accent"],
    restaurantThemes.fresh.accent,
  );
});
