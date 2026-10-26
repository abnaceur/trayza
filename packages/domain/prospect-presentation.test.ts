import test from "node:test";
import assert from "node:assert/strict";
import { designs, deliverables, imagePlan, presentationFingerprint, presentationReadiness, validateProspect } from "../../scripts/lib/prospect-presentation.mjs";

function fixture() {
  return {
    schemaVersion: 1, id: "test-cafe", name: "Test Café", demo: true,
    previewUrl: "https://preview.example.test/restaurants/test-cafe",
    brand: { primary: "#245b46", secondary: "#c7a263", background: "#f3f7f0", font: "serif", sourceUrl: "https://example.test", reviewedBy: "reviewer" },
    menu: { importedAt: "2026-10-23", sourceUrl: "https://example.test/menu", expectedProductCount: 1 },
    products: [{ id: "soup", name: "Soup", category: "Starters", priceFils: 1800, image: { status: "flagged", reason: "No authorized source photo" } }],
  };
}
function withEvidence(record: ReturnType<typeof fixture>) {
  const fingerprint = presentationFingerprint(record);
  return { ...record,
    qr: Object.fromEntries(designs.map((design) => [design, { ...Object.fromEntries(deliverables.map((key) => [key, `assets/${design}/${key}`])), fingerprint, verified: true, decodedUrl: record.previewUrl }])),
    validation: {
      mobile: { fingerprint, url: record.previewUrl, passed: true, reviewedBy: "reviewer", screenshotAsset: "mobile.png" },
      preview: { fingerprint, url: record.previewUrl, passed: true },
    },
  };
}
test("missing imagery is pending, never a text-only generation job", () => {
  const [job] = imagePlan(fixture());
  assert.equal(job.status, "pending");
  assert.equal(job.reason, "missing-reference");
  assert.equal("prompt" in job, false);
});
test("reference editing requires rights, usability and actual dish analysis", () => {
  const record: any = fixture();
  record.products[0].image.reference = { asset: "original.webp", sourceUrl: "https://example.test/soup.jpg", usable: true };
  assert.equal(imagePlan(record)[0].reason, "rights-pending");
  record.products[0].image.reference.rightsEvidence = "restaurant authorization #1";
  assert.equal(imagePlan(record)[0].reason, "dish-analysis-pending");
  record.products[0].image.reference.analysis = "One bowl of tomato soup, no garnish";
  assert.equal(imagePlan(record)[0].status, "ready-for-reference-edit");
  assert.match(imagePlan(record)[0].prompt, /Preserve every visible ingredient, quantity, portion size/);
});
test("readiness requires all three decoded QR sets and mobile/preview evidence", () => {
  assert.equal(presentationReadiness(fixture()).presentationReady, false);
  const record = withEvidence(fixture());
  assert.equal(presentationReadiness(record).presentationReady, true);
  record.qr[designs[0]].decodedUrl = "https://example.test/wrong";
  assert.ok(presentationReadiness(record).blockers.includes(`qr-unverified:${designs[0]}`));
});
test("menu or branding changes invalidate previous QR and visual checks", () => {
  const record = withEvidence(fixture());
  record.products[0].priceFils += 100;
  assert.equal(presentationReadiness(record).presentationReady, false);
  assert.ok(presentationReadiness(record).blockers.includes("mobile-visual-review-required"));
});
test("missing items and unprocessed photos cannot pass silently", () => {
  const record: any = fixture();
  record.menu.expectedProductCount = 2;
  record.products[0].image = {};
  const result = presentationReadiness(withEvidence(record));
  assert.ok(result.blockers.includes("menu-import-incomplete"));
  assert.ok(result.blockers.includes("image-unprocessed:soup"));
});
test("reject unsafe identity, duplicate products, CSS and non-web preview URLs", () => {
  for (const override of [{ id: "../escape" }, { previewUrl: "javascript:alert(1)" }, { brand: { ...fixture().brand, primary: "red;display:none" } }, { products: [...fixture().products, ...fixture().products] }]) {
    assert.throws(() => validateProspect({ ...fixture(), ...override }));
  }
});
test("partial menus, missing prices and local previews cannot be sales-ready", () => {
  const record: any = fixture();
  record.menu.coverage = "partial";
  record.products[0].priceFils = null;
  assert.throws(() => validateProspect(record));
  record.products[0].priceReason = "Source requires variant selection";
  record.previewUrl = "http://127.0.0.1:3100/prospects/test-cafe";
  const result = presentationReadiness(withEvidence(record));
  for (const blocker of ["menu-import-incomplete", "menu-prices-pending", "public-preview-required"]) assert.ok(result.blockers.includes(blocker));
});

test("original photos require retained provenance and responsive assets, without claiming AI editing", () => {
  const record: any = fixture();
  record.products[0].image = { status: "draft-original", aiGenerated: false,
    processing: "orientation-and-proportional-resize-only", masterAsset: "original.jpg",
    sourceSha256: "a".repeat(64), reference: { sourceUrl: "https://example.test/soup.jpg" },
    variants: [{asset: "soup.webp", width: 640, height: 480, format: "webp"}] };
  assert.equal(presentationReadiness(withEvidence(record)).presentationReady, true);
  delete record.products[0].image.masterAsset;
  assert.ok(presentationReadiness(withEvidence(record)).blockers.includes("image-unprocessed:soup"));
});

test("original-only instruction never creates an AI edit job, even with editing rights", () => {
  const record: any = fixture();
  record.imagePolicy = { mode: "original-only" };
  record.products[0].image = { reference: { asset: "original.jpg", sourceUrl: "https://example.test/soup.jpg", usable: true, rightsEvidence: "authorized", analysis: "One soup bowl" } };
  const [job] = imagePlan(record);
  assert.equal(job.status, "ready-for-original-framing");
  assert.equal(job.aiGenerated, false);
  assert.equal("prompt" in job, false);
  record.products[0].image = { ...record.products[0].image, status: "draft", aiGenerated: true, masterAsset: "generated.png", variants: [{asset: "generated.webp", width: 640, format: "webp"}], fidelityReview: { reviewedBy: "reviewer", sameDish: true } };
  assert.ok(presentationReadiness(withEvidence(record)).blockers.includes("image-unprocessed:soup"));
});

test("a branch conflict blocks readiness and an address change invalidates previous checks", () => {
  const record: any = withEvidence(fixture());
  record.locationEvidence = { reviewRequired: "Menu branch differs from the published street address" };
  assert.ok(presentationReadiness(withEvidence(record)).blockers.includes("branch-applicability-review-required"));
  delete record.locationEvidence.reviewRequired;
  const reviewed = withEvidence(record);
  reviewed.location = "Another branch";
  assert.ok(presentationReadiness(reviewed).blockers.includes("mobile-visual-review-required"));
});
