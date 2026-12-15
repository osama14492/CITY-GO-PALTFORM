type ResendMessage = {
  from: string;
  to: string[];
  subject: string;
  text: string;
  html: string;
};

function readMailConfig(): { apiKey: string; from: string } | null {
  const apiKey = process.env.RESEND_API_KEY?.trim();
  const from = process.env.RESEND_FROM_EMAIL?.trim();
  if (!apiKey || !from || !/^.+<[^<>\s]+@[^<>\s]+\.[^<>\s]+>$|^[^<>\s]+@[^<>\s]+\.[^<>\s]+$/.test(from)) {
    return null;
  }
  return { apiKey, from };
}

async function sendWithResend(message: Omit<ResendMessage, "from">): Promise<void> {
  const config = readMailConfig();
  if (!config) throw new Error("EMAIL_DELIVERY_NOT_CONFIGURED");

  let response: Response;
  try {
    response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + config.apiKey,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ ...message, from: config.from }),
      cache: "no-store",
      signal: AbortSignal.timeout(12_000),
    });
  } catch {
    throw new Error("EMAIL_PROVIDER_UNREACHABLE");
  }

  if (!response.ok) {
    const status = response.status;
    if (status === 401 || status === 403) throw new Error("EMAIL_PROVIDER_AUTH_FAILED");
    if (status === 422) throw new Error("EMAIL_SENDER_OR_RECIPIENT_NOT_VERIFIED");
    if (status === 429) throw new Error("EMAIL_PROVIDER_RATE_LIMITED");
    throw new Error("EMAIL_PROVIDER_REJECTED");
  }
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
  await sendWithResend({
    to: [input.to],
    subject: textCopy.subject,
    text: [
      textCopy.heading,
      "",
      textCopy.intro,
      "",
      url.toString(),
      "",
      "This link expires at " + expiry + ". If you did not request this, ignore this message.",
    ].join("\n"),
    html: '<!doctype html><html><body style="font-family:Arial,sans-serif;color:#102E36"><h1>' +
      textCopy.heading + "</h1><p>" + textCopy.intro +
      '</p><p><a href="' + url.toString() +
      '" style="background:#19BDAA;color:#102E36;padding:12px 20px;border-radius:8px;text-decoration:none">Continue to CITY GO</a></p><p>This link expires at ' +
      expiry + '.</p><p>If you did not request this, ignore this message.</p></body></html>',
  });
}

/** Harmless Resend check: no account, login token, or database write. */
export async function sendBootstrapTestEmail(to: string): Promise<void> {
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to)) throw new Error("EMAIL_DESTINATION_INVALID");
  await sendWithResend({
    to: [to],
    subject: "CITY GO — اختبار إعداد البريد",
    text: "تم إرسال هذه الرسالة للتأكد من إعداد خدمة البريد الإلكتروني في CITY GO. لم يتم إنشاء حساب أو تغيير أي بيانات.",
    html: '<!doctype html><html><body style="font-family:Arial,sans-serif;color:#102E36"><h1>CITY GO</h1><p>تم إرسال هذه الرسالة للتأكد من إعداد خدمة البريد الإلكتروني في CITY GO.</p><p>لم يتم إنشاء حساب أو تغيير أي بيانات.</p></body></html>',
  });
}
