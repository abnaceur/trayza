import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
const key = () => {
  const value = process.env.HALL_PAYMENT_ENCRYPTION_KEY;
  if (!value || !/^[a-fA-F0-9]{64}$/.test(value))
    throw new Error("PAYMENT_SECRET_STORAGE_UNAVAILABLE");
  return Buffer.from(value, "hex");
};
export const secretFingerprint = (value: string) =>
  createHash("sha256").update(value).digest("hex").slice(0, 16);
export function encryptPaymentSecret(value: string, configurationId: string) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  cipher.setAAD(Buffer.from(configurationId));
  const body = Buffer.concat([cipher.update(value, "utf8"), cipher.final()]);
  return [iv, cipher.getAuthTag(), body]
    .map((b) => b.toString("base64url"))
    .join(".");
}
export function resolvePaymentSecret(config: any): string {
  let secret: string;
  if (config.secret_reference) {
    if (!/^HALL_TAP_SECRET_[A-Z0-9_]+$/.test(config.secret_reference))
      throw new Error("INVALID_SECRET_REFERENCE");
    secret = process.env[config.secret_reference] || "";
  } else {
    if (!config.secret_ciphertext)
      throw new Error("PAYMENT_CREDENTIAL_MISSING");
    const parts = config.secret_ciphertext.split(".");
    if (parts.length !== 3) throw new Error("PAYMENT_CREDENTIAL_INVALID");
    const [iv, tag, body] = parts.map((p: string) =>
        Buffer.from(p, "base64url"),
      ),
      cipher = createDecipheriv("aes-256-gcm", key(), iv);
    cipher.setAAD(Buffer.from(config.id));
    cipher.setAuthTag(tag);
    secret = Buffer.concat([cipher.update(body), cipher.final()]).toString(
      "utf8",
    );
  }
  if (!secret || secretFingerprint(secret) !== config.secret_fingerprint)
    throw new Error("PAYMENT_CREDENTIAL_VERSION_CHANGED");
  return secret;
}
