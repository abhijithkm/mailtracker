import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT c.*,
        (SELECT COUNT(*) FROM sends s WHERE s.campaign_id = c.id AND s.status = 'sent') AS sent_count,
        (SELECT COUNT(*) FROM sends s WHERE s.campaign_id = c.id AND s.open_count > 0)  AS opened_count,
        (SELECT COUNT(*) FROM sends s WHERE s.campaign_id = c.id AND s.click_count > 0) AS clicked_count,
        (SELECT COUNT(*) FROM sends s WHERE s.campaign_id = c.id AND s.status = 'failed') AS failed_count
       FROM campaigns c ORDER BY c.created_at DESC`
    )
    .all();
  return Response.json(rows);
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const subject = (body.subject || "").trim();
  const html = body.html || "";
  if (!subject) return Response.json({ error: "subject is required" }, { status: 400 });
  if (!html.trim()) return Response.json({ error: "body is required" }, { status: 400 });

  const db = getDb();
  const row = db
    .prepare(
      `INSERT INTO campaigns (subject, html, from_name, list_id, track_opens, track_clicks)
       VALUES (?, ?, ?, ?, ?, ?) RETURNING *`
    )
    .get(
      subject,
      html,
      body.fromName || process.env.GMAIL_FROM_NAME || "",
      body.listId ? Number(body.listId) : null,
      body.trackOpens === false ? 0 : 1,
      body.trackClicks === false ? 0 : 1
    );
  return Response.json(row);
}
