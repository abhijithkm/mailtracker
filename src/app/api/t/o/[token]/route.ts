import { getDb } from "@/lib/db";
import { classifyUserAgent, clientIp, sqlNow } from "@/lib/tracking";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

// 1x1 transparent GIF
const GIF = Buffer.from("R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7", "base64");

function gifResponse() {
  return new Response(GIF, {
    status: 200,
    headers: {
      "Content-Type": "image/gif",
      "Content-Length": String(GIF.length),
      "Cache-Control": "no-store, no-cache, must-revalidate, private, max-age=0",
      Pragma: "no-cache",
      Expires: "0",
    },
  });
}

export async function GET(
  req: Request,
  ctx: { params: Promise<{ token: string }> }
) {
  const { token: raw } = await ctx.params;
  const token = raw.replace(/\.gif$/i, "");
  try {
    const db = getDb();
    const send = db
      .prepare("SELECT id, unsubscribed_at FROM sends WHERE token = ?")
      .get(token) as { id: number; unsubscribed_at: string | null } | undefined;

    if (send) {
      const ua = req.headers.get("user-agent");
      const kind = classifyUserAgent(ua);
      const ip = clientIp(req);
      const now = sqlNow();

      db.prepare(
        `UPDATE sends SET open_count = open_count + 1,
           last_opened_at = ?,
           first_opened_at = COALESCE(first_opened_at, ?)
         WHERE id = ?`
      ).run(now, now, send.id);

      db.prepare(
        "INSERT INTO events (send_id, type, user_agent, ip) VALUES (?, 'open', ?, ?)"
      ).run(send.id, `${kind}:${ua ?? ""}`.slice(0, 400), ip);
    }
  } catch (err) {
    // Never break the email render because tracking failed.
    console.error("open tracking failed", err);
  }
  return gifResponse();
}

export async function HEAD() {
  return gifResponse();
}

export async function POST(
  req: Request,
  ctx: { params: Promise<{ token: string }> }
) {
  return GET(req, ctx);
}
