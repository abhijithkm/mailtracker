import nodemailer, { type Transporter } from "nodemailer";

/**
 * Gmail over SMTP with an App Password — deliberately no OAuth: no Google
 * Cloud project, no consent screen, no token refresh to maintain.
 *
 * `SMTP_HOST` / `SMTP_PORT` / `SMTP_SECURE` exist so you can point the whole
 * pipeline at a local sink (Mailpit, MailHog, smtp4dev) and watch tracked
 * email work end to end without spending your daily Gmail quota.
 */
function transportConfig() {
  const host = process.env.SMTP_HOST?.trim() || "smtp.gmail.com";
  const isGmail = host === "smtp.gmail.com";
  const port = Number(process.env.SMTP_PORT || (isGmail ? 465 : 587));
  const secureRaw = process.env.SMTP_SECURE?.trim();
  const secure = secureRaw ? secureRaw === "true" || secureRaw === "1" : port === 465;
  const user = process.env.GMAIL_USER?.trim() || "";
  const pass = process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, "") || "";
  return { host, port, secure, user, pass, isGmail };
}

/**
 * Gmail insists on both an address and an app password; a local sink usually
 * accepts anything, so only the address is required there.
 */
export function mailerConfigured(): boolean {
  const c = transportConfig();
  return Boolean(c.user && (c.pass || !c.isGmail));
}

let cached: Transporter | null = null;
let cachedKey = "";

export function getTransport(): Transporter {
  if (!mailerConfigured()) {
    throw new Error(
      "Gmail is not configured. Add GMAIL_USER and GMAIL_APP_PASSWORD to .env.local (see SETUP.md)."
    );
  }
  const c = transportConfig();
  const key = `${c.host}:${c.port}:${c.secure}:${c.user}`;
  if (cached && key === cachedKey) return cached;

  cached = nodemailer.createTransport({
    host: c.host,
    port: c.port,
    secure: c.secure,
    // A local sink with no auth config should still work.
    auth: c.pass ? { user: c.user, pass: c.pass } : undefined,
    tls: { minVersion: "TLSv1_2" },
  });
  cachedKey = key;
  return cached;
}

export type SmtpCheck = { ok: true } | { ok: false; error: string };

/**
 * `transport.verify()` — logs in and says hello without delivering anything.
 * This is what the Setup page's "Test connection" button calls, so a bad app
 * password is discovered here rather than halfway through a real campaign.
 */
export async function checkMailer(): Promise<SmtpCheck> {
  if (!mailerConfigured()) {
    return {
      ok: false,
      error: "GMAIL_USER and GMAIL_APP_PASSWORD are not set in .env.local.",
    };
  }
  try {
    await getTransport().verify();
    return { ok: true };
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const hint = /authenticationfailed|username and password|535/i.test(message)
      ? " — that usually means the app password is wrong or 2-Step Verification was turned off. Create a fresh one at myaccount.google.com/apppasswords."
      : "";
    return { ok: false, error: `${message}${hint}` };
  }
}

export type SendArgs = {
  to: string;
  toName?: string;
  subject: string;
  html: string;
  text?: string;
  fromName?: string;
  unsubscribeUrl?: string;
  headers?: Record<string, string>;
};

export async function sendMail(args: SendArgs) {
  const transport = getTransport();
  const { user } = transportConfig();
  const fromName = args.fromName || process.env.GMAIL_FROM_NAME || "";
  const from = fromName
    ? `"${fromName.replace(/["\n]/g, "")}" <${user}>`
    : user;

  const headers: Record<string, string> = { ...(args.headers || {}) };
  if (args.unsubscribeUrl) {
    // Makes Gmail show its own native "Unsubscribe" button, which also
    // protects deliverability once you send to more than a few people.
    headers["List-Unsubscribe"] = `<${args.unsubscribeUrl}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }

  const info = await transport.sendMail({
    from,
    to: args.toName
      ? `"${args.toName.replace(/["\n]/g, "")}" <${args.to}>`
      : args.to,
    subject: args.subject,
    html: args.html,
    text: args.text,
    headers,
  });

  return { messageId: (info.messageId as string) || `${Date.now()}@mailtracker` };
}
