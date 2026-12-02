import { getDb } from "@/lib/db";
import { isEmail, normalizeEmail } from "@/lib/emails";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  const rows = db
    .prepare(
      `SELECT r.*,
        (SELECT COUNT(*) FROM sends s WHERE s.recipient_id = r.id AND s.status='sent') AS sent_count,
        (SELECT COUNT(*) FROM sends s WHERE s.recipient_id = r.id AND s.open_count > 0) AS opened_count
       FROM recipients r ORDER BY r.created_at DESC`
    )
    .all();
  return Response.json(rows);
}

export async function POST(req: Request) {
  const { email, name } = await req.json().catch(() => ({}));
  const clean = normalizeEmail(email);
  if (!isEmail(clean)) {
    return Response.json({ error: "A valid email is required" }, { status: 400 });
  }
  const db = getDb();
  const row = db
    .prepare(
      `INSERT INTO recipients (email, name) VALUES (?, ?)
       ON CONFLICT(email) DO UPDATE SET name = excluded.name
       RETURNING *`
    )
    .get(clean, (name ?? "").trim());
  return Response.json(row);
}

export async function DELETE(req: Request) {
  const id = Number(new URL(req.url).searchParams.get("id"));
  if (!id) return Response.json({ error: "id is required" }, { status: 400 });
  getDb().prepare("DELETE FROM recipients WHERE id = ?").run(id);
  return Response.json({ ok: true });
}
