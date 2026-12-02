import { getDb } from "@/lib/db";
import { parseRecipients } from "@/lib/emails";

export const dynamic = "force-dynamic";

export async function GET(_req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const db = getDb();
  const list = db.prepare("SELECT * FROM lists WHERE id = ?").get(Number(id));
  if (!list) return Response.json({ error: "not found" }, { status: 404 });
  const members = db
    .prepare(
      `SELECT r.* FROM recipients r JOIN list_members lm ON lm.recipient_id = r.id
       WHERE lm.list_id = ? ORDER BY r.email`
    )
    .all(Number(id));
  return Response.json({ ...(list as object), members });
}

export async function POST(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const { emails } = await req.json().catch(() => ({ emails: [] }));
  const db = getDb();
  const listId = Number(id);
  const { accepted, rejected } = parseRecipients(emails);
  let added = 0;
  const upsert = db.prepare(
    `INSERT INTO recipients (email, name) VALUES (?, ?)
     ON CONFLICT(email) DO UPDATE SET name = CASE
       WHEN excluded.name != '' THEN excluded.name ELSE recipients.name END
     RETURNING id`
  );
  for (const { email, name } of accepted) {
    const r = upsert.get(email, name) as { id: number };
    const res = db
      .prepare("INSERT OR IGNORE INTO list_members (list_id, recipient_id) VALUES (?, ?)")
      .run(listId, r.id);
    added += res.changes;
  }
  return Response.json({ added, rejected });
}

export async function DELETE(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const { id } = await ctx.params;
  const memberId = Number(new URL(req.url).searchParams.get("memberId"));
  const db = getDb();
  if (memberId) {
    db.prepare("DELETE FROM list_members WHERE list_id = ? AND recipient_id = ?").run(
      Number(id),
      memberId
    );
    return Response.json({ ok: true });
  }
  db.prepare("DELETE FROM lists WHERE id = ?").run(Number(id));
  return Response.json({ ok: true });
}
