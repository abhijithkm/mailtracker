import { getDb } from "@/lib/db";
import { parseRecipients } from "@/lib/emails";

export const dynamic = "force-dynamic";

export async function GET() {
  const db = getDb();
  const lists = db
    .prepare(
      `SELECT l.*, (SELECT COUNT(*) FROM list_members lm WHERE lm.list_id = l.id) AS member_count
       FROM lists l ORDER BY l.created_at DESC`
    )
    .all();
  return Response.json(lists);
}

export async function POST(req: Request) {
  const body = await req.json().catch(() => ({}));
  const db = getDb();
  const name = (body.name || "").trim();
  if (!name) return Response.json({ error: "name is required" }, { status: 400 });

  const list = db.prepare("INSERT INTO lists (name) VALUES (?) RETURNING *").get(name) as {
    id: number;
  };

  // Optional inline members: any format the pasteboard gives you.
  const { accepted, rejected } = parseRecipients(
    Array.isArray(body.emails) ? body.emails : (body.emails ?? "")
  );

  const addMember = db.prepare(
    "INSERT OR IGNORE INTO list_members (list_id, recipient_id) VALUES (?, ?)"
  );
  const upsert = db.prepare(
    `INSERT INTO recipients (email, name) VALUES (?, ?)
     ON CONFLICT(email) DO UPDATE SET name = CASE
       WHEN excluded.name != '' THEN excluded.name ELSE recipients.name END
     RETURNING id`
  );
  for (const { email, name } of accepted) {
    const r = upsert.get(email, name) as { id: number };
    addMember.run(list.id, r.id);
  }
  return Response.json({ ...list, added: accepted.length, rejected });
}
