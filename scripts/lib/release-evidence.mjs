export const requiredReleaseEvidence = [
  "remote_ci", "security_scan", "load_test", "merchant_acceptance",
  "wallet_acceptance", "payout_operations", "restaurant_authorizations",
  "image_rights", "menu_arabic_allergens", "physical_devices",
  "offhost_restore", "monitor_alerts", "notification_delivery", "owner_signoff",
];
/** Validate recorded sign-offs, not the truth of external claims. Release owners
 * must inspect the referenced evidence. Never populate this from demo fixtures. */
export function releaseEvidenceChecks(evidence, now = Date.now()) {
  const failures = [];
  if (!evidence || evidence.version !== 1) return ["EVIDENCE_VERSION_REQUIRED"];
  if (!/^[a-f0-9]{40}$/.test(evidence.commit || "")) failures.push("RELEASE_COMMIT_REQUIRED");
  for (const image of ["backend", "customer", "edge", "postgres"])
    if (!/^\S+@sha256:[a-f0-9]{64}$/.test(evidence.images?.[image] || "")) failures.push(`PINNED_IMAGE_REQUIRED:${image}`);
  if (!["mall_manual", "provider_split", "restaurant_direct"].includes(evidence.payout_model)) failures.push("PAYOUT_MODEL_REQUIRED");
  for (const name of requiredReleaseEvidence) {
    const entry = evidence.signoffs?.[name];
    const timestamp = Date.parse(entry?.verified_at || "");
    if (entry?.status !== "passed" || typeof entry.reviewer !== "string" || entry.reviewer.trim().length < 3 ||
        typeof entry.reference !== "string" || entry.reference.trim().length < 10 ||
        !Number.isFinite(timestamp) || timestamp > now || now - timestamp > 30 * 86400000)
      failures.push(`CURRENT_SIGNOFF_REQUIRED:${name}`);
  }
  return failures;
}
