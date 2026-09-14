import { test } from "node:test";
import assert from "node:assert/strict";
import { releaseEvidenceChecks, requiredReleaseEvidence } from "../../scripts/lib/release-evidence.mjs";
test("production evidence never treats absent or stale sign-offs as success", () => {
  assert.deepEqual(releaseEvidenceChecks(null), ["EVIDENCE_VERSION_REQUIRED"]);
  const now = Date.now();
  const fixture = {
    version: 1, commit: "a".repeat(40), payout_model: "mall_manual",
    images: Object.fromEntries(["backend", "customer", "edge", "postgres"].map(key => [key, `fixture@sha256:${"b".repeat(64)}`])),
    signoffs: Object.fromEntries(requiredReleaseEvidence.map(name => [name, { status: "passed", reviewer: "Test fixture only", reference: "Not real launch evidence", verified_at: new Date(now).toISOString() }])),
  };
  assert.deepEqual(releaseEvidenceChecks(fixture, now), []);
  fixture.payout_model = "restaurant_direct";
  assert.deepEqual(releaseEvidenceChecks(fixture, now), []);
  fixture.signoffs.wallet_acceptance.verified_at = new Date(now - 31 * 86400000).toISOString();
  assert.ok(releaseEvidenceChecks(fixture, now).includes("CURRENT_SIGNOFF_REQUIRED:wallet_acceptance"));
  fixture.payout_model = "unknown";
  assert.ok(releaseEvidenceChecks(fixture, now).includes("PAYOUT_MODEL_REQUIRED"));
});
