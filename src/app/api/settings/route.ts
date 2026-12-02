import { getDb } from "@/lib/db";
import { mailerConfigured } from "@/lib/mailer";
import { baseUrl } from "@/lib/tracking";

export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  const db = getDb();
  const counts = db
    .prepare(
      `SELECT
        (SELECT COUNT(*) FROM recipients)  AS recipients,
        (SELECT COUNT(*) FROM campaigns)   AS campaigns,
        (SELECT COUNT(*) FROM sends WHERE status = 'sent') AS sent,
        (SELECT COUNT(*) FROM events WHERE type = 'open')  AS opens,
        (SELECT COUNT(*) FROM events WHERE type = 'click') AS clicks`
    )
    .get();
  return Response.json({
    gmailUser: process.env.GMAIL_USER || null,
    fromName: process.env.GMAIL_FROM_NAME || null,
    mailerConfigured: mailerConfigured(),
    publicBaseUrl: baseUrl(req),
    appUrl: new URL(req.url).origin,
    counts,
  });
}

/**
 * POST /api/settings — SMTP handshake + login only (verify()), no delivery.
 * Lets you confirm an app password works before spending a real send.
 */
export async function POST() {
  const { checkMailer } = await import("@/lib/mailer");
  const result = await checkMailer();
  return Response.json(result, { status: result.ok ? 200 : 409 });
}
