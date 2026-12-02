import { getDb } from "@/lib/db";
import { sqlNow, verifyUnsubscribe } from "@/lib/tracking";

export const dynamic = "force-dynamic";
export const runtime = "nodejs";

function page(title: string, body: string) {
  return new Response(
    `<!doctype html><html><head><meta charset="utf-8">
     <meta name="viewport" content="width=device-width,initial-scale=1">
     <title>${title}</title></head>
     <body style="font-family:ui-sans-serif,system-ui,-apple-system,Segoe UI,Roboto,sans-serif;
                  background:#0b1020;color:#e6e8f0;margin:0;display:grid;place-items:center;
                  min-height:100vh;padding:24px">
       <div style="max-width:420px;text-align:center;background:#151b30;border:1px solid #26304d;
                   border-radius:16px;padding:32px">
         <h1 style="font-size:20px;margin:0 0 12px">${title}</h1>
         <p style="color:#9aa4c0;line-height:1.6;margin:0">${body}</p>
       </div>
     </body></html>`,
    { status: 200, headers: { "Content-Type": "text/html; charset=utf-8" } }
  );
}

async function handle(token: string) {
  const data = await verifyUnsubscribe(token);
  if (!data) return page("Invalid link", "This unsubscribe link is not valid.");

  const db = getDb();
  const now = sqlNow();
  // Opt the address out across every campaign, not just this one.
  const info = db
    .prepare("UPDATE sends SET unsubscribed_at = ? WHERE recipient_id = ? AND unsubscribed_at IS NULL")
    .run(now, data.recipientId);

  if (info.changes > 0 && data.sendId) {
    try {
      db.prepare("INSERT INTO events (send_id, type) VALUES (?, 'unsubscribe')").run(data.sendId);
    } catch {
      /* the send row may already be gone; the opt-out above is what matters */
    }
  }
  return page(
    "You're unsubscribed",
    "You won't receive any more email from us. Sorry to see you go — and thanks for reading."
  );
}

export async function GET(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  try {
    return await handle(token);
  } catch (e) {
    console.error(e);
    return page("Something went wrong", "We could not process that request.");
  }
}

// Gmail one-click unsubscribe posts here.
export async function POST(_req: Request, ctx: { params: Promise<{ token: string }> }) {
  const { token } = await ctx.params;
  try {
    const data = await verifyUnsubscribe(token);
    if (!data) return new Response("invalid", { status: 400 });
    const db = getDb();
    db
      .prepare(
        "UPDATE sends SET unsubscribed_at = ? WHERE recipient_id = ? AND unsubscribed_at IS NULL"
      )
      .run(sqlNow(), data.recipientId);
    return new Response("ok");
  } catch (e) {
    console.error("one-click unsubscribe failed", e);
    return new Response("error", { status: 500 });
  }
}
