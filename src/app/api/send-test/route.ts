import { getDb } from "@/lib/db";
import { mailerConfigured, sendMail } from "@/lib/mailer";
import { isEmail, normalizeEmail } from "@/lib/emails";
import { baseUrl, buildTrackedHtml, htmlToText, newToken, signUnsubscribe } from "@/lib/tracking";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * POST /api/send-test  { campaignId, to }
 * Dry-run delivery to yourself: real tracking, real pixel, no list required.
 */
export async function POST(req: Request) {
  const { campaignId, to } = await req.json().catch(() => ({}));
  if (!campaignId || !to) {
    return Response.json({ error: "campaignId and to are required" }, { status: 400 });
  }
  if (!mailerConfigured()) {
    return Response.json(
      {
        error:
          "Gmail is not connected. Add GMAIL_USER and GMAIL_APP_PASSWORD to .env.local and restart — the Setup page has the 2-minute walkthrough.",
      },
      { status: 409 }
    );
  }
  const testEmail = normalizeEmail(to);
  if (!isEmail(testEmail)) {
    return Response.json({ error: "That does not look like an email address" }, { status: 400 });
  }

  const db = getDb();
  const campaign = db.prepare("SELECT * FROM campaigns WHERE id = ?").get(Number(campaignId)) as
    | { id: number; subject: string; html: string; from_name: string; track_opens: number; track_clicks: number }
    | undefined;
  if (!campaign) return Response.json({ error: "Campaign not found" }, { status: 404 });

  // The token in the pixel/links is a FK-backed row per (campaign, recipient),
  // so the address has to exist as a contact for the test's opens to land
  // anywhere. Reuse the real contact when we can; otherwise add a clearly
  // labelled one (deleting it would cascade away the send row and its events).
  const existing = db
    .prepare("SELECT id, email, name FROM recipients WHERE email = ?")
    .get(testEmail) as { id: number; email: string; name: string } | undefined;
  const recipient =
    existing ??
    (db
      .prepare(
        `INSERT INTO recipients (email, name) VALUES (?, 'Test send') RETURNING id, email, name`
      )
      .get(testEmail) as { id: number; email: string; name: string });

  const token = newToken();
  const info = db
    .prepare(
      "INSERT INTO sends (campaign_id, recipient_id, token, status) VALUES (?, ?, ?, 'pending')"
    )
    .run(campaign.id, recipient.id, token);

  const base = baseUrl(req);
  const unsubscribeUrl = `${base}/api/unsubscribe/${await signUnsubscribe(
    Number(info.lastInsertRowid),
    recipient.id
  )}`;

  const { html } = buildTrackedHtml({
    html: campaign.html,
    base,
    token,
    recipient,
    unsubscribeUrl,
    trackOpens: Boolean(campaign.track_opens),
    trackClicks: Boolean(campaign.track_clicks),
  });

  try {
    const { messageId } = await sendMail({
      to: recipient.email,
      toName: recipient.name,
      subject: campaign.subject,
      html,
      text: htmlToText(html),
      fromName: campaign.from_name,
      unsubscribeUrl,
    });
    db.prepare(
      "UPDATE sends SET status='sent', sent_at=datetime('now'), message_id=? WHERE id=?"
    ).run(messageId, info.lastInsertRowid);
    return Response.json({
      ok: true,
      to: recipient.email,
      createdContact: !existing,
      sendId: Number(info.lastInsertRowid),
    });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    db.prepare("UPDATE sends SET status='failed', error=? WHERE id=?").run(
      message.slice(0, 500),
      info.lastInsertRowid
    );
    return Response.json({ error: message }, { status: 500 });
  }
}
