import nodemailer, { type Transporter } from "nodemailer";

let cached: Transporter | null = null;

export function mailerConfigured(): boolean {
  return Boolean(process.env.GMAIL_USER && process.env.GMAIL_APP_PASSWORD);
}

export function getTransport(): Transporter {
  if (cached) return cached;
  if (!mailerConfigured()) {
    throw new Error(
      "Gmail is not configured. Add GMAIL_USER and GMAIL_APP_PASSWORD to .env.local (see SETUP.md)."
    );
  }
  cached = nodemailer.createTransport({
    host: "smtp.gmail.com",
    port: 465,
    secure: true,
    auth: {
      user: process.env.GMAIL_USER,
      pass: process.env.GMAIL_APP_PASSWORD?.replace(/\s+/g, ""),
    },
  });
  return cached;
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
  const fromName = args.fromName || process.env.GMAIL_FROM_NAME || "";
  const from = fromName
    ? `"${fromName.replace(/"/g, "")}" <${process.env.GMAIL_USER}>`
    : (process.env.GMAIL_USER as string);

  const headers: Record<string, string> = { ...(args.headers || {}) };
  if (args.unsubscribeUrl) {
    // Makes Gmail show its own native "Unsubscribe" button, which also
    // protects deliverability once you send to more than a few people.
    headers["List-Unsubscribe"] = `<${args.unsubscribeUrl}>`;
    headers["List-Unsubscribe-Post"] = "List-Unsubscribe=One-Click";
  }

  const info = await transport.sendMail({
    from,
    to: args.toName ? `"${args.toName.replace(/"/g, "")}" <${args.to}>` : args.to,
    subject: args.subject,
    html: args.html,
    text: args.text,
    headers,
  });

  return { messageId: info.messageId as string };
}
