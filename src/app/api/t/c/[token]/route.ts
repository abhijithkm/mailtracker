import { getDb } from "@/lib/db";
import { classifyUserAgent, clientIp, sqlNow } from "@/lib/tracking";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

/**
 * Click-through redirect.
 *
 * The tracked HTML points links here:
 *   /api/t/c/<send token>?u=<base64url of the real url>&i=<link index>
 *
 * We record the click, then 302 to the destination. A real 302 (instead of
 * rendering a page) keeps the recipient's experience seamless.
 *
 * The destination is only accepted if it decodes to a valid http(s) URL —
 * anything else (javascript:, data:, garbage) is rejected with a 400 and is
 * NOT logged, so this endpoint can never become an open redirector or be
 * farmed for fake click events.
 */
export async function GET(
  req: Request,
  ctx: { params: Promise<{ token: string }> }
) {
  const { token } = await ctx.params;
  const url = new URL(req.url);
  const raw = url.searchParams.get("u") || "";

  let destination: string | null = null;
  try {
    const decoded = Buffer.from(raw, "base64url").toString("utf8");
    const parsed = new URL(decoded);
    if (parsed.protocol === "http:" || parsed.protocol === "https:") {
      destination = parsed.toString();
    }
  } catch {
    destination = null;
  }

  if (!destination) {
    return new Response("Invalid or missing destination URL.", {
      status: 400,
      headers: { "content-type": "text/plain; charset=utf-8", "cache-control": "no-store" },
    });
  }

  try {
    const db = getDb();
    const send = db
      .prepare("SELECT id FROM sends WHERE token = ?")
      .get(token) as { id: number } | undefined;

    if (send) {
      const ua = req.headers.get("user-agent");
      const kind = classifyUserAgent(ua);
      const ip = clientIp(req);
      const now = sqlNow();

      db.prepare(
        `UPDATE sends SET click_count = click_count + 1,
           first_clicked_at = COALESCE(first_clicked_at, ?)
         WHERE id = ?`
      ).run(now, send.id);

      db.prepare(
        `INSERT INTO events (send_id, type, url, user_agent, ip)
         VALUES (?, 'click', ?, ?, ?)`
      ).run(send.id, destination, `${kind}:${ua ?? ""}`.slice(0, 400), ip);
    }
  } catch (err) {
    console.error("click tracking failed", err);
  }

  return Response.redirect(destination, 302);
}
