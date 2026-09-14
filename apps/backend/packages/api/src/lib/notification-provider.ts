import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";
const nodemailer = require("nodemailer");
const key = () => {
  if (!process.env.HALL_MFA_ENCRYPTION_KEY)
    throw new Error("NOTIFICATION_KEY_REQUIRED");
  return createHash("sha256")
    .update(`hall-notification:${process.env.HALL_MFA_ENCRYPTION_KEY}`)
    .digest();
};
export function encryptNotification(id: string, payload: unknown) {
  const iv = randomBytes(12),
    c = createCipheriv("aes-256-gcm", key(), iv);
  c.setAAD(Buffer.from(id));
  const data = Buffer.concat([
    c.update(JSON.stringify(payload), "utf8"),
    c.final(),
  ]);
  return [iv, c.getAuthTag(), data]
    .map((v) => v.toString("base64url"))
    .join(".");
}
export function decryptNotification(id: string, value: string) {
  const [iv, tag, data] = value
      .split(".")
      .map((v) => Buffer.from(v, "base64url")),
    c = createDecipheriv("aes-256-gcm", key(), iv);
  c.setAAD(Buffer.from(id));
  c.setAuthTag(tag);
  return JSON.parse(
    Buffer.concat([c.update(data), c.final()]).toString("utf8"),
  );
}
export type TransactionalNotification = {
  recipient: string;
  subject: string;
  text: string;
};
export type NotificationAdapter = {
  send(id: string, payload: TransactionalNotification): Promise<void>;
};
export function notificationAdapter(
  channel: "email" | "sms",
): NotificationAdapter {
  if (channel === "email")
    return {
      async send(id, payload) {
        const local =
          process.env.NODE_ENV !== "production" && !process.env.HALL_SMTP_HOST;
        if (
          !local &&
          (!process.env.HALL_SMTP_HOST || !process.env.HALL_MAIL_FROM)
        )
          throw new Error("EMAIL_NOT_CONFIGURED");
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
        try {
          await transport.sendMail({
            from: local
              ? "Courtyard <orders@hall.example>"
              : process.env.HALL_MAIL_FROM,
            to: payload.recipient,
            subject: payload.subject,
            text: payload.text,
            messageId: `<${id}@hall-notifications>`,
          });
        } finally {
          transport.close();
        }
      },
    };
  return {
    async send(_id, payload) {
      const account = process.env.HALL_SMS_ACCOUNT_SID,
        token = process.env.HALL_SMS_AUTH_TOKEN,
        from = process.env.HALL_SMS_FROM;
      if (!/^AC[a-fA-F0-9]{32}$/.test(account || "") || !token || !from)
        throw new Error("SMS_NOT_CONFIGURED");
      const r = await fetch(
        `https://api.twilio.com/2010-04-01/Accounts/${account}/Messages.json`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${Buffer.from(`${account}:${token}`).toString("base64")}`,
            "Content-Type": "application/x-www-form-urlencoded",
          },
          body: new URLSearchParams({
            To: payload.recipient,
            From: from,
            Body: payload.text,
          }),
          signal: AbortSignal.timeout(15000),
          redirect: "error",
        },
      );
      if (!r.ok) throw new Error("SMS_PROVIDER_UNAVAILABLE");
    },
  };
}
