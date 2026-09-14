import { test } from "node:test";
import assert from "node:assert/strict";
import { customerMenuDescription } from "../../apps/customer-web/lib/customer-menu-copy.ts";
test("customer copy omits research provenance but preserves real descriptions and allergen warnings", () => {
  assert.equal(customerMenuDescription("Reference price, not confirmed for ordering. Branch source https://example.com"), "");
  assert.equal(customerMenuDescription("Demo menu selection researched 2026. Source: https://example.com"), "");
  assert.equal(customerMenuDescription("Grilled chicken. Contains milk and sesame."), "Grilled chicken. Contains milk and sesame.");
  assert.equal(customerMenuDescription("دجاج مشوي. يحتوي على الحليب."), "دجاج مشوي. يحتوي على الحليب.");
});
