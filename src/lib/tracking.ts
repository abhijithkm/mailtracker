import crypto from "node:crypto";
import { SignJWT, jwtVerify } from "jose";

export function newToken(): string {
  return crypto.randomBytes(18).toString("base64url");
}

/** Absolute base URL used inside emails (pixels + wrapped links). */
export function baseUrl(req?: Request): string {
  const configured = process.env.PUBLIC_BASE_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  if (req) {
    const url = new URL(req.url);
    // Trust the proxy headers the Arena preview / Vercel set.
    const proto = req.headers.get("x-forwarded-proto") || url.protocol.replace(":", "");
    const host = req.headers.get("x-forwarded-host") || req.headers.get("host") || url.host;
    return `${proto}://${host}`;
  }
  return "http://localhost:3000";
}

function secret(): Uint8Array {
  return new TextEncoder().encode(
    process.env.UNSUBSCRIBE_SECRET || "mailtracker-dev-secret-do-not-use-in-production"
  );
}

export async function signUnsubscribe(sendId: number, recipientId: number): Promise<string> {
  return new SignJWT({ s: sendId, r: recipientId })
    .setProtectedHeader({ alg: "HS256" })
    .setIssuedAt()
    .setExpirationTime("2y")
    .sign(secret());
}

export async function verifyUnsubscribe(
  token: string
): Promise<{ sendId: number; recipientId: number } | null> {
  try {
    const { payload } = await jwtVerify(token, secret());
    return { sendId: Number(payload.s), recipientId: Number(payload.r) };
  } catch {
    return null;
  }
}

export type RewriteResult = {
  html: string;
  links: number;
  hasUnsubscribeLink: boolean;
};

/**
 * Turns a plain campaign body into a tracked one:
 *  - every http(s) link is replaced with a /api/t/c/... redirect,
 *  - an invisible 1x1 tracking pixel is appended,
 *  - a {{unsubscribe_url}} placeholder is filled in.
 *
 * Also renders simple {{name}} / {{email}} merge tags from the recipient.
 */
export function buildTrackedHtml(opts: {
  html: string;
  base: string;
  token: string;
  recipient: { name: string; email: string };
  unsubscribeUrl: string;
  trackOpens: boolean;
  trackClicks: boolean;
}): RewriteResult {
  const { base, token, recipient, unsubscribeUrl } = opts;
  let html = opts.html;
  let links = 0;

  // Merge tags
  html = html
    .replaceAll("{{name}}", escapeHtml(recipient.name || recipient.email.split("@")[0]))
    .replaceAll("{{email}}", escapeHtml(recipient.email))
    .replaceAll("{{unsubscribe_url}}", unsubscribeUrl);

  const hasUnsubscribeLink = html.includes(unsubscribeUrl);

  if (opts.trackClicks) {
    html = html.replace(
      /(<a\b[^>]*?\bhref\s*=\s*)(["'])(https?:\/\/[^"']+)\2/gi,
      (_m, pre: string, quote: string, url: string) => {
        // Never wrap our own tracking or unsubscribe endpoints.
        if (url.startsWith(base + "/api/t/") || url === unsubscribeUrl) {
          return `${pre}${quote}${url}${quote}`;
        }
        links += 1;
        const wrapped = `${base}/api/t/c/${token}?u=${Buffer.from(url).toString(
          "base64url"
        )}&i=${links}`;
        return `${pre}${quote}${wrapped}${quote}`;
      }
    );
  }

  if (opts.trackOpens) {
    const pixel = `<img src="${base}/api/t/o/${token}.gif" width="1" height="1" alt="" style="display:block;border:0;outline:none;text-decoration:none;width:1px;height:1px" />`;
    html = /<\/body>/i.test(html)
      ? html.replace(/<\/body>/i, `${pixel}</body>`)
      : html + pixel;
  }

  return { html, links, hasUnsubscribeLink };
}

function escapeHtml(s: string): string {
  return s
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;");
}

/** Minimal HTML -> text conversion for the text/plain part of the email. */
export function htmlToText(html: string): string {
  return html
    .replace(/<style[\s\S]*?<\/style>/gi, "")
    .replace(/<script[\s\S]*?<\/script>/gi, "")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|h[1-6]|li|tr)>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

/**
 * Bots and privacy proxies (Gmail proxy, Apple Mail Privacy Protection,
 * Outlook previews) inflate open rates. We still record every event, but
 * flag obviously non-human ones so the UI can filter them.
 */
export function classifyUserAgent(ua: string | null): "human" | "bot" | "proxy" {
  if (!ua) return "bot";
  // Normalise separators first: Gmail's proxy shows up both as
  // "[GoogleImageProxy]" and "[Google Image Proxy]", and Apple relays are
  // written as "Apple-Mail" / "Apple Mail" depending on client version.
  const flat = ua.toLowerCase().replace(/[\s_.-]+/g, "");
  const proxyMarkers = [
    "googleimageproxy",
    "googleusercontent.com/proxy",
    "ggpht.com",
    "yahoomailproxy",
    "aolmailproxy",
    "microsoftimagereader",
    "bingpreview",
    "applenews",
    "mailchimp",
    "sendgrid",
    "imageproxy",
  ];
  if (proxyMarkers.some((m) => flat.includes(m))) return "proxy";
  // Security scanners and link prefetchers open everything, always, in
  // seconds — they must never count as an open.
  const botMarkers = [
    "bot",
    "crawler",
    "spider",
    "preview",
    "curl",
    "wget",
    "pythonrequests",
    "headless",
    "phantomjs",
    "symantec",
    "proofpoint",
    "mimecast",
    "barracuda",
    "fireeye",
    "messagelabs",
    "fortinet",
    "sophos",
    "trendmicro",
    "sucuri",
    "googlefetch",
    "casanet",
    "urlretriever",
    "urlscan",
    "slackbot",
    "discordbot",
    "telegrambot",
    "whatsapp",
    "microsoftbitdev",
  ];
  if (botMarkers.some((m) => flat.includes(m))) return "bot";
  return "human";
}

/**
 * Timestamp in the same `YYYY-MM-DD HH:MM:SS` (UTC) shape as SQLite's
 * `datetime('now')`, so every stored time compares and sorts consistently.
 */
export function sqlNow(d: Date = new Date()): string {
  return d.toISOString().replace("T", " ").slice(0, 19);
}

/**
 * Coarse client address for the activity log. We keep the first three octets
 * of an IPv4 (or the first 3 hextets of an IPv6) and drop the rest — enough to
 * spot "all these opens came from one Google proxy range" without storing a
 * full IP per recipient.
 */
export function clientIp(req: Request): string {
  const raw =
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    req.headers.get("x-real-ip") ||
    "";
  if (!raw) return "";
  const parts = raw.split(".");
  if (parts.length === 4) return [...parts.slice(0, 3), "0"].join(".");
  const v6 = raw.split(":");
  if (v6.length > 4) return [...v6.slice(0, 3), "::"].join(":");
  return raw;
}
