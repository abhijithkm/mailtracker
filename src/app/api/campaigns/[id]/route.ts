import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/** Campaign detail + per-recipient engagement, for the dashboard drill-down. */
export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const db = getDb();
  const campaign = db.prepare("SELECT * FROM campaigns WHERE id = ?").get(Number(id));
  if (!campaign) return Response.json({ error: "not found" }, { status: 404 });

  const sends = db
    .prepare(
      `SELECT s.*, r.email, r.name
       FROM sends s JOIN recipients r ON r.id = s.recipient_id
       WHERE s.campaign_id = ? ORDER BY s.first_opened_at IS NULL, s.last_opened_at DESC`
    )
    .all(Number(id));

  const timeline = db
    .prepare(
      `SELECT e.type, e.created_at, e.url, e.user_agent, r.email
       FROM events e JOIN sends s ON s.id = e.send_id
       JOIN recipients r ON r.id = s.recipient_id
       WHERE s.campaign_id = ? ORDER BY e.created_at DESC LIMIT 200`
    )
    .all(Number(id));

  return Response.json({ ...(campaign as object), sends, timeline });
}

export async function DELETE(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  getDb().prepare("DELETE FROM campaigns WHERE id = ?").run(Number(id));
  return Response.json({ ok: true });
}
