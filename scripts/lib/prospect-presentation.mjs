import { createHash } from "node:crypto";

export const designs = ["minimal-elegant", "restaurant-signature", "premium-table-display"];
export const deliverables = ["png", "svg", "a6Pdf", "a5Pdf", "sharing"];
const present = (value) => typeof value === "string" && value.trim().length > 0;
export function webUrl(value) {
  try {
    const url = new URL(value);
    return ["https:", "http:"].includes(url.protocol) && !url.username && !url.password;
  } catch { return false; }
}
export function validateProspect(record) {
  if (record.schemaVersion !== 1 || !/^[a-z0-9][a-z0-9_-]{0,79}$/.test(record.id || ""))
    throw new Error("A version-1 prospect with a safe, unique id is required");
  if (!present(record.name) || !webUrl(record.previewUrl)) throw new Error("Name and preview URL required");
  const brand = record.brand;
  if (!brand || ![brand.primary, brand.secondary, brand.background].every((c) => /^#[0-9a-f]{6}$/i.test(c)) ||
      !["sans-serif", "serif", "monospace"].includes(brand.font))
    throw new Error("Brand colors and a supported font family are required");
  if (!Array.isArray(record.products) || new Set(record.products.map((p) => p.id)).size !== record.products.length)
    throw new Error("Products must have unique ids");
  for (const product of record.products) {
    if (!present(product.id) || !present(product.name) || !present(product.category) ||
        !(Number.isSafeInteger(product.priceFils) && product.priceFils >= 0 || product.priceFils === null && present(product.priceReason)))
      throw new Error("Every product requires an id, name, category and integer AED price in fils");
  }
  return record;
}

// Evidence is tied to content: changing a dish, preview URL or branding invalidates old checks.
export function presentationFingerprint(record) {
  return createHash("sha256").update(JSON.stringify({
    id: record.id, name: record.name, previewUrl: record.previewUrl,
    location: record.location, locationEvidence: record.locationEvidence,
    brand: record.brand, menu: record.menu, products: record.products, imagePolicy: record.imagePolicy,
  })).digest("hex");
}

export function imagePlan(record) {
  validateProspect(record);
  return record.products.map((product) => {
    const reference = product.image?.reference;
    let reason;
    if (!reference?.asset || !webUrl(reference.sourceUrl)) reason = "missing-reference";
    else if (reference.usable !== true) reason = "unusable-reference";
    if (record.imagePolicy?.mode === "original-only") return {
      productId: product.id, status: reason ? "pending" : "ready-for-original-framing",
      reason, reference: reference || null, aiGenerated: false,
      processing: "orientation-and-proportional-resize-only",
    };
    if (!reason && !present(reference.rightsEvidence)) reason = "rights-pending";
    else if (!reason && !present(reference.analysis)) reason = "dish-analysis-pending";
    return {
      productId: product.id, status: reason ? "pending" : "ready-for-reference-edit", reason,
      reference: reference || null,
      ...(reason ? {} : { prompt: `Edit only the supplied reference photograph of ${product.name}. Observed dish: ${reference.analysis}. Preserve every visible ingredient, quantity, portion size, arrangement, serving vessel and plating. Never add garnish, ingredients or food hidden in the reference. Improve natural lighting, sharpness and background only. Photorealistic square mobile menu photo; preferred master 2048 x 2048. Use a consistent ${record.brand.background} background and natural light across this restaurant's menu. If accurate restoration is impossible, leave pending. Output is an AI-generated draft awaiting restaurant authorization.` }),
    };
  });
}

export function presentationReadiness(record) {
  validateProspect(record);
  const blockers = [];
  const fingerprint = presentationFingerprint(record);
  if (record.locationEvidence?.reviewRequired) blockers.push("branch-applicability-review-required");
  if (["localhost", "127.0.0.1", "[::1]"].includes(new URL(record.previewUrl).hostname)) blockers.push("public-preview-required");
  if (record.demo !== true) blockers.push("demonstration-label-required");
  if (!record.menu?.importedAt || !webUrl(record.menu?.sourceUrl) || !record.products.length ||
      record.menu.expectedProductCount !== record.products.length || record.menu.coverage === "partial" || record.menu.coverage === "pending") blockers.push("menu-import-incomplete");
  if (record.products.some((p) => p.priceFils === null)) blockers.push("menu-prices-pending");
  for (const job of imagePlan(record)) {
    const product = record.products.find((p) => p.id === job.productId);
    const image = product.image;
    if (image?.status === "flagged" && present(image.reason)) continue;
    if (image?.status === "draft-original" && image.aiGenerated === false &&
        image.processing === "orientation-and-proportional-resize-only" && image.masterAsset &&
        image.sourceSha256 && image.reference?.sourceUrl && image.variants?.length &&
        image.variants.every(v=>v.asset && ["webp","avif"].includes(v.format) && v.width>0)) continue;
    if (record.imagePolicy?.mode === "original-only") {
      blockers.push(`image-unprocessed:${product.id}`);
      continue;
    }
    if (job.reason || image?.aiGenerated !== true || image?.status !== "draft" ||
        !image.masterAsset || !image.variants?.length ||
        !image.variants.every((v) => v.asset && ["webp", "avif"].includes(v.format) && v.width > 0) ||
        !image.fidelityReview?.reviewedBy || image.fidelityReview?.sameDish !== true)
      blockers.push(`image-unprocessed:${product.id}`);
  }
  if (!record.brand.sourceUrl || !record.brand.reviewedBy) blockers.push("branding-review-required");
  if (record.brand.logoAsset && !record.brand.logoRightsEvidence) blockers.push("logo-rights-required");
  for (const design of designs) {
    const qr = record.qr?.[design];
    if (!qr || qr.fingerprint !== fingerprint || deliverables.some((key) => !qr[key]) ||
        qr.decodedUrl !== record.previewUrl || qr.verified !== true)
      blockers.push(`qr-unverified:${design}`);
  }
  const mobile = record.validation?.mobile;
  if (mobile?.fingerprint !== fingerprint || !mobile?.reviewedBy || !mobile?.screenshotAsset ||
      mobile?.passed !== true || mobile?.url !== record.previewUrl)
    blockers.push("mobile-visual-review-required");
  const preview = record.validation?.preview;
  if (preview?.fingerprint !== fingerprint || preview?.url !== record.previewUrl || preview?.passed !== true)
    blockers.push("preview-destination-unverified");
  return { presentationReady: blockers.length === 0, fingerprint, blockers };
}
