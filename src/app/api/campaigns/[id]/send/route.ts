import { getDb } from "@/lib/db";
import { mailerConfigured, sendMail } from "@/lib/mailer";
import {
  baseUrl,
  buildTrackedHtml,
  htmlToText,
  signUnsubscribe,
  newToken,
} from "@/lib/tracking";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";
export const maxDuration = 300;

type Campaign = {
  id: number;
  subject: string;
  html: string;
  from_name: string;
  list_id: number | null;
  track_opens: number;
  track_clicks: number;
};

/**
 * POST /api/campaigns/:id/send
 *
 * Renders one personalised, tracked copy of the campaign per recipient,
 * upserts the send row, and delivers it over Gmail SMTP. One failure never
 * stops the rest of the batch; the per-recipient error lands on the send row.
 */
export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const db = getDb();
  const campaign = db
    .prepare("SELECT * FROM campaigns WHERE id = ?")
    .get(Number(id)) as Campaign | undefined;

  if (!campaign) return Response.json({ error: "Campaign not found" }, { status: 404 });

  if (!mailerConfigured()) {
    return Response.json(
      {
        error:
          "Gmail is not connected. Add GMAIL_USER and GMAIL_APP_PASSWORD to .env.local and restart — the Setup page walks you through it.",
      },
      { status: 409 }
    );
  }

  // Optional explicit recipient ids; otherwise the whole list.
  let body: { recipientIds?: number[]; test?: string } = {};
  try {
    body = await req.json();
  } catch {
    /* empty body is fine */
  }

  const recipients = body.recipientIds?.length
    ? (db
        .prepare(
          `SELECT id, email, name FROM recipients WHERE id IN (${body.recipientIds
            .map(() => "?")
            .join(",")})`
        )
        .all(...body.recipientIds) as { id: number; email: string; name: string }[])
    : campaign.list_id
      ? (db
          .prepare(
            `SELECT r.id, r.email, r.name FROM recipients r
             JOIN list_members lm ON lm.recipient_id = r.id
             WHERE lm.list_id = ?
               -- never re-send to someone who already got this campaign…
               AND r.id NOT IN (SELECT recipient_id FROM sends WHERE campaign_id = ?)
               -- …and never to anyone who unsubscribed from ANY campaign.
               AND r.id NOT IN (SELECT recipient_id FROM sends WHERE unsubscribed_at IS NOT NULL)`
          )
          .all(campaign.list_id, campaign.id) as {
          id: number;
          email: string;
          name: string;
        }[])
      : [];

  if (!recipients.length) {
    return Response.json({ error: "No recipients to send to" }, { status: 400 });
  }

  const base = baseUrl(req);
  const results: { email: string; ok: boolean; error?: string }[] = [];

  for (const r of recipients) {
    // Reuse the token if this person was already queued (e.g. a retry after
    // a failure) so old links keep working.
    const existing = db
      .prepare("SELECT id, token, unsubscribed_at FROM sends WHERE campaign_id = ? AND recipient_id = ?")
      .get(campaign.id, r.id) as
      | { id: number; token: string; unsubscribed_at: string | null }
      | undefined;

    const optedOut = db
      .prepare(
        "SELECT 1 FROM sends WHERE recipient_id = ? AND unsubscribed_at IS NOT NULL LIMIT 1"
      )
      .get(r.id);
    if (optedOut) {
      results.push({ email: r.email, ok: false, error: "unsubscribed" });
      continue;
    }

    const token = existing?.token ?? newToken();
    if (!existing) {
      db.prepare(
        "INSERT INTO sends (campaign_id, recipient_id, token, status) VALUES (?, ?, ?, 'pending')"
      ).run(campaign.id, r.id, token);
    }
    const sendId = (
      db
        .prepare("SELECT id FROM sends WHERE campaign_id = ? AND recipient_id = ?")
        .get(campaign.id, r.id) as { id: number }
    ).id;

    const unsubToken = await signUnsubscribe(sendId, r.id);
    const unsubscribeUrl = `${base}/api/unsubscribe/${unsubToken}`;

    const { html } = buildTrackedHtml({
      html: campaign.html,
      base,
      token,
      recipient: r,
      unsubscribeUrl,
      trackOpens: Boolean(campaign.track_opens),
      trackClicks: Boolean(campaign.track_clicks),
    });

    try {
      const { messageId } = await sendMail({
        to: r.email,
        toName: r.name,
        subject: campaign.subject,
        html,
        text: htmlToText(html),
        fromName: campaign.from_name,
        unsubscribeUrl,
      });
      db.prepare(
        "UPDATE sends SET status = 'sent', sent_at = datetime('now'), message_id = ?, error = NULL WHERE id = ?"
      ).run(messageId, sendId);
      results.push({ email: r.email, ok: true });
    } catch (err) {
      const message = err instanceof Error ? err.message : String(err);
      db.prepare("UPDATE sends SET status = 'failed', error = ? WHERE id = ?").run(
        message.slice(0, 500),
        sendId
      );
      results.push({ email: r.email, ok: false, error: message });
    }
  }

  const sentOk = results.filter((r) => r.ok).length;
  db.prepare(
    `UPDATE campaigns SET status = 'sent', sent_at = COALESCE(sent_at, datetime('now'))
     WHERE id = ? AND status != 'sent'`
  ).run(campaign.id);

  return Response.json({ sent: sentOk, failed: results.length - sentOk, results });
}
