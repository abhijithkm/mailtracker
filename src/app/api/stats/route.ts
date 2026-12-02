import { getDb } from "@/lib/db";

export const dynamic = "force-dynamic";

/**
 * Dashboard aggregate: totals + a 14-day activity series.
 * "Human opens" excludes known privacy proxies and prefetchers.
 */
export async function GET() {
  const db = getDb();

  const totals = db
    .prepare(
      `SELECT
         (SELECT COUNT(*) FROM campaigns)                                        AS campaigns,
         (SELECT COUNT(*) FROM campaigns WHERE status='sent')                     AS campaigns_sent,
         (SELECT COUNT(*) FROM recipients)                                        AS recipients,
         (SELECT COUNT(*) FROM sends WHERE status='sent')                         AS delivered,
         (SELECT COUNT(*) FROM sends WHERE status='failed')                       AS failed,
         (SELECT COUNT(DISTINCT s.id) FROM sends s WHERE s.open_count > 0)        AS opened,
         (SELECT COUNT(DISTINCT s.id) FROM sends s WHERE s.click_count > 0)       AS clicked,
         (SELECT COUNT(*) FROM sends WHERE unsubscribed_at IS NOT NULL)           AS unsubscribed,
         (SELECT COUNT(*) FROM events WHERE type='open')                          AS open_events,
         (SELECT COUNT(*) FROM events WHERE type='open'
            AND (user_agent LIKE 'human:%' OR user_agent IS NULL))               AS human_open_events,
         (SELECT COUNT(*) FROM events WHERE type='click')                         AS click_events`
    )
    .get() as Record<string, number>;

  const counts = db
    .prepare(
      `SELECT date(created_at) AS day,
              SUM(CASE WHEN type='open'  THEN 1 ELSE 0 END) AS opens,
              SUM(CASE WHEN type='click' THEN 1 ELSE 0 END) AS clicks
       FROM events
       WHERE created_at >= date('now','-13 day')
       GROUP BY day`
    )
    .all() as { day: string; opens: number; clicks: number }[];

  // Always return a dense 14-day series: a chart that skips empty days makes a
  // quiet week look like a spike.
  const byDay = new Map(counts.map((c) => [c.day, c]));
  const daily: { day: string; opens: number; clicks: number }[] = [];
  for (let i = 13; i >= 0; i--) {
    const d = new Date(Date.now() - i * 86400000).toISOString().slice(0, 10);
    daily.push({ day: d, opens: byDay.get(d)?.opens ?? 0, clicks: byDay.get(d)?.clicks ?? 0 });
  }

  const recent = db
    .prepare(
      `SELECT e.type, e.created_at, e.url, r.email, c.subject, c.id AS campaign_id
       FROM events e
       JOIN sends s ON s.id = e.send_id
       JOIN recipients r ON r.id = s.recipient_id
       JOIN campaigns c ON c.id = s.campaign_id
       ORDER BY e.created_at DESC LIMIT 15`
    )
    .all();

  const campaigns = db
    .prepare(
      `SELECT c.id, c.subject, c.status, c.sent_at, c.created_at,
        (SELECT COUNT(*) FROM sends s WHERE s.campaign_id=c.id AND s.status='sent') AS sent,
        (SELECT COUNT(*) FROM sends s WHERE s.campaign_id=c.id AND s.open_count>0)  AS opened,
        (SELECT COUNT(*) FROM sends s WHERE s.campaign_id=c.id AND s.click_count>0) AS clicked
       FROM campaigns c ORDER BY c.created_at DESC LIMIT 5`
    )
    .all();

  const rate = (n: number, d: number) => (d > 0 ? Math.round((n / d) * 1000) / 10 : 0);

  return Response.json({
    totals: {
      ...totals,
      openRate: rate(totals.opened, totals.delivered),
      clickRate: rate(totals.clicked, totals.delivered),
    },
    daily,
    recent,
    campaigns,
  });
}
