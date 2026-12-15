import nodemailer, { type Transporter } from "nodemailer";

type MailConfig = {
  host: string;
  port: number;
  secure: boolean;
  user: string;
  appPassword: string;
  from: string;
};

function readMailConfig(): MailConfig | null {
  const user = process.env.GMAIL_SMTP_USER?.trim();
  const appPassword = process.env.GMAIL_SMTP_APP_PASSWORD?.replace(/\s+/g, "");
  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const portRaw = process.env.SMTP_PORT?.trim() || "465";
  const port = Number(portRaw);
  if (!user || !appPassword || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(user)) return null;
  if (!Number.isInteger(port) || port < 1 || port > 65535) return null;
  return {
    host,
    port,
    secure: process.env.SMTP_SECURE?.trim() !== "false",
    user,
    appPassword,
    from: process.env.EMAIL_FROM?.trim() || `CITY GO <${user}>`,
  };
}

let cachedTransport: { key: string; transport: Transporter } | null = null;

function getTransport(config: MailConfig): Transporter {
  const key = [config.host, config.port, config.secure, config.user].join("|");
  if (cachedTransport?.key === key) return cachedTransport.transport;
  const transport = nodemailer.createTransport({
    host: config.host,
    port: config.port,
    secure: config.secure,
    auth: { user: config.user, pass: config.appPassword },
    connectionTimeout: 10_000,
    greetingTimeout: 10_000,
    socketTimeout: 15_000,
    tls: { minVersion: "TLSv1.2" },
  });
  cachedTransport = { key, transport };
  return transport;
}

export type SecurityEmailKind = "verification" | "password-reset";

const copy: Record<SecurityEmailKind, { subject: string; heading: string; intro: string }> = {
  verification: {
    subject: "Verify your CITY GO email",
    heading: "Verify your email",
    intro: "Use the secure link below to verify your CITY GO account.",
  },
  "password-reset": {
    subject: "Reset your CITY GO password",
    heading: "Reset your password",
    intro: "A password reset was requested for your CITY GO account.",
  },
};

export async function sendSecurityEmail(input: {
  to: string;
  kind: SecurityEmailKind;
  token: string;
  expiresAt: Date;
}): Promise<void> {
  const config = readMailConfig();
  if (!config) throw new Error("EMAIL_DELIVERY_NOT_CONFIGURED");
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(input.to)) {
    throw new Error("EMAIL_DESTINATION_INVALID");
  }
  if (!/^[A-Za-z0-9_-]{43}$/.test(input.token)) throw new Error("EMAIL_TOKEN_INVALID");
  const baseUrl = process.env.APP_BASE_URL?.trim();
  if (!baseUrl || !/^https:\/\//i.test(baseUrl)) throw new Error("APP_BASE_URL_NOT_CONFIGURED");

  const url = new URL(
    input.kind === "verification" ? "/verify-email" : "/reset-password",
    baseUrl,
  );
  url.searchParams.set("token", input.token);
  const textCopy = copy[input.kind];
  const expiry = input.expiresAt.toISOString();
  await getTransport(config).sendMail({
    from: config.from,
    to: input.to,
    subject: textCopy.subject,
    text: `${textCopy.heading}\n\n${textCopy.intro}\n\n${url.toString()}\n\nThis link expires at ${expiry}. If you did not request this, ignore this message.`,
    html: `<!doctype html><html><body style="font-family:Arial,sans-serif;color:#102E36"><h1>${textCopy.heading}</h1><p>${textCopy.intro}</p><p><a href="${url.toString()}" style="background:#19BDAA;color:#102E36;padding:12px 20px;border-radius:8px;text-decoration:none">Continue to CITY GO</a></p><p>This link expires at ${expiry}.</p><p>If you did not request this, ignore this message.</p></body></html>`,
  });
}


/** Harmless SMTP check: no account, login token, or database write. */
export async function sendBootstrapTestEmail(to: string): Promise<void> {
  const config = readMailConfig();
  if (!config) throw new Error("EMAIL_DELIVERY_NOT_CONFIGURED");
  if (!/^[^\\s@]+@[^\\s@]+\\.[^\\s@]+$/.test(to)) throw new Error("EMAIL_DESTINATION_INVALID");
  await getTransport(config).sendMail({
    from: config.from,
    to,
    subject: "CITY GO — اختبار إعداد البريد",
    text: "تم إرسال هذه الرسالة للتأكد من إعداد البريد الإلكتروني في CITY GO. لم يتم إنشاء حساب أو تغيير أي بيانات.",
    html: "<!doctype html><html><body style=\"font-family:Arial,sans-serif;color:#102E36\"><h1>CITY GO</h1><p>تم إرسال هذه الرسالة للتأكد من إعداد البريد الإلكتروني في CITY GO.</p><p>لم يتم إنشاء حساب أو تغيير أي بيانات.</p></body></html>",
  });
}
