import {
  createCipheriv,
  createDecipheriv,
  randomBytes,
  createHash,
} from "node:crypto";
import type { MedusaContainer } from "@medusajs/framework/types";
import { accessDb } from "./staff-session";
const nodemailer = require("nodemailer");
const key = () =>
  createHash("sha256")
    .update(`hall-access-mail:${process.env.HALL_MFA_ENCRYPTION_KEY}`)
    .digest();
export function encryptMail(value: object) {
  const iv = randomBytes(12),
    cipher = createCipheriv("aes-256-gcm", key(), iv);
  const body = Buffer.concat([
    cipher.update(JSON.stringify(value), "utf8"),
    cipher.final(),
  ]);
  return [iv, cipher.getAuthTag(), body]
    .map((b) => b.toString("base64url"))
    .join(".");
}
export function decryptMail(value: string) {
  const [iv, tag, data] = value
    .split(".")
    .map((v) => Buffer.from(v, "base64url"));
  const cipher = createDecipheriv("aes-256-gcm", key(), iv);
  cipher.setAuthTag(tag);
  return JSON.parse(
    Buffer.concat([cipher.update(data), cipher.final()]).toString("utf8"),
  );
}
export function staffOrigin() {
  const origin =
    process.env.HALL_STAFF_ORIGIN ||
    (process.env.NODE_ENV !== "production" ? "http://localhost:3100" : "");
  const url = new URL(origin);
  if (process.env.NODE_ENV === "production" && url.protocol !== "https:")
    throw new Error("STAFF_HTTPS_REQUIRED");
  return url.origin;
}
export async function deliverStaffMail(container: MedusaContainer) {
  const local =
    process.env.NODE_ENV !== "production" && !process.env.HALL_SMTP_HOST;
  if (!local && (!process.env.HALL_SMTP_HOST || !process.env.HALL_MAIL_FROM))
    return;
  const transport = nodemailer.createTransport({
    host: local ? "127.0.0.1" : process.env.HALL_SMTP_HOST,
    port: local ? 21025 : Number(process.env.HALL_SMTP_PORT || 587),
    secure: process.env.HALL_SMTP_SECURE === "true",
    requireTLS: !local,
    auth: process.env.HALL_SMTP_USER
      ? {
          user: process.env.HALL_SMTP_USER,
          pass: process.env.HALL_SMTP_PASSWORD,
        }
      : undefined,
    connectionTimeout: 10000,
    greetingTimeout: 10000,
    socketTimeout: 15000,
    logger: false,
    debug: false,
    disableFileAccess: true,
    disableUrlAccess: true,
  });
  const db = accessDb(container);
  // A bounded batch and SKIP LOCKED permit multiple workers. SMTP is at-least-once;
  // a retry sends the same single-use link, never a second credential.
  for (let n = 0; n < 10; n++) {
    const found = await db.transaction(async (trx) => {
      const mail = await trx("hall_access_mail")
        .where({ status: "pending" })
        .where("next_attempt_at", "<=", new Date())
        .forUpdate()
        .skipLocked()
        .first();
      if (!mail) return false;
      const token = await trx("hall_access_token")
        .where({ id: mail.token_id })
        .first();
      if (
        !token ||
        token.used_at ||
        new Date(token.expires_at).getTime() <= Date.now()
      ) {
        await trx("hall_access_mail")
          .where({ id: mail.id })
          .update({ status: "expired", encrypted_payload: null });
        return true;
      }
      try {
        const data = decryptMail(mail.encrypted_payload);
        await transport.sendMail({
          from: local
            ? "Courtyard <staff@hall.example>"
            : process.env.HALL_MAIL_FROM,
          to: data.email,
          subject:
            data.kind === "invite"
              ? "Courtyard staff invitation / دعوة موظف"
              : "Reset your password / استعادة كلمة المرور",
          text: `Courtyard Food Hall\n\n${data.kind === "invite" ? "Accept your staff invitation" : "Reset your staff password"}:\n${data.url}\n\nThis link expires and works once. If you did not request it, ignore this message.\nهذا الرابط مؤقت ويُستخدم مرة واحدة. تجاهل الرسالة إذا لم تطلبها.`,
          messageId: `<${mail.id}@hall.example>`,
        });
        await trx("hall_access_mail")
          .where({ id: mail.id })
          .update({
            status: "sent",
            sent_at: new Date(),
            encrypted_payload: null,
            attempts: mail.attempts + 1,
            last_error: null,
          });
      } catch {
        await trx("hall_access_mail")
          .where({ id: mail.id })
          .update({
            status: mail.attempts >= 4 ? "failed" : "pending",
            attempts: mail.attempts + 1,
            next_attempt_at: new Date(
              Date.now() + Math.min(3600000, 30000 * 2 ** mail.attempts),
            ),
            last_error: "SMTP_DELIVERY_FAILED",
          });
      }
      return true;
    });
    if (!found) break;
  }
  transport.close();
}
