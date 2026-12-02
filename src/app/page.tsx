"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar, Badge, EmptyState, Sparkline, StatCard } from "@/components/ui";
import { timeAgo } from "@/lib/ui";

type Stats = {
  totals: {
    campaigns: number;
    campaigns_sent: number;
    recipients: number;
    delivered: number;
    failed: number;
    opened: number;
    clicked: number;
    unsubscribed: number;
    open_events: number;
    human_open_events: number;
    click_events: number;
    openRate: number;
    clickRate: number;
  };
  daily: { day: string; opens: number; clicks: number }[];
  recent: {
    type: string;
    created_at: string;
    url: string | null;
    email: string;
    subject: string;
    campaign_id: number;
  }[];
  campaigns: {
    id: number;
    subject: string;
    status: string;
    sent_at: string | null;
    created_at: string;
    sent: number;
    opened: number;
    clicked: number;
  }[];
};

const eventMeta: Record<string, { label: string; tone: string; verb: string }> = {
  open: { label: "Opened", tone: "brand", verb: "opened" },
  click: { label: "Clicked", tone: "success", verb: "clicked a link in" },
  unsubscribe: { label: "Unsubscribed", tone: "danger", verb: "unsubscribed from" },
  reply: { label: "Replied", tone: "warn", verb: "replied to" },
};

export default function Dashboard() {
  const [stats, setStats] = useState<Stats | null>(null);
  const [mailer, setMailer] = useState<{ mailerConfigured: boolean; publicBaseUrl: string } | null>(
    null
  );

  useEffect(() => {
    let alive = true;
    const load = () =>
      fetch("/api/stats")
        .then((r) => r.json())
        .then((d) => alive && setStats(d))
        .catch(() => {});
    load();
    fetch("/api/settings")
      .then((r) => r.json())
      .then(setMailer)
      .catch(() => {});
    // Poll so opens from your phone show up while you watch the dashboard.
    const t = setInterval(load, 10000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, []);

  if (!stats) {
    return <div className="py-24 text-center text-sm text-mist-500">Loading your dashboard…</div>;
  }

  const t = stats.totals;
  const hasData = t.campaigns > 0 || t.delivered > 0;

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Dashboard</h1>
          <p className="mt-1 text-sm text-mist-500">
            Live open &amp; click activity across everything you&apos;ve sent.
          </p>
        </div>
        <div className="flex gap-2">
          <Link href="/campaigns/new" className="btn-primary">
            <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="2">
              <path d="M12 5v14M5 12h14" strokeLinecap="round" />
            </svg>
            New campaign
          </Link>
        </div>
      </div>

      {mailer && !mailer.mailerConfigured && (
        <div className="card flex flex-wrap items-center justify-between gap-4 border-amber-400/30 bg-amber-400/[0.07] px-5 py-4">
          <div className="min-w-0">
            <p className="text-sm font-semibold text-amber-200">
              One step left: connect your Gmail
            </p>
            <p className="mt-1 text-[12.5px] leading-relaxed text-mist-400">
              Tracking works right now — the demo campaign below proves it. But sending needs{" "}
              <code className="text-amber-200">GMAIL_USER</code> and{" "}
              <code className="text-amber-200">GMAIL_APP_PASSWORD</code> in{" "}
              <code className="text-amber-200">.env.local</code>. No Google Cloud project, no
              OAuth — just an app password from your Google account.
            </p>
          </div>
          <Link href="/settings" className="btn-primary shrink-0">
            Open setup
          </Link>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard
          label="Emails delivered"
          value={t.delivered}
          sub={t.failed ? `${t.failed} failed` : "all good"}
          icon={
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M22 11.1V12a10 10 0 1 1-5.9-9.1" strokeLinecap="round" />
              <path d="M22 4L12 14l-3-3" strokeLinecap="round" strokeLinejoin="round" />
            </svg>
          }
        />
        <StatCard
          label="Open rate"
          value={`${t.openRate}%`}
          sub={`${t.opened} of ${t.delivered} people opened`}
          accent="brand"
          icon={
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M1.5 12S5 5 12 5s10.5 7 10.5 7-3.5 7-10.5 7S1.5 12 1.5 12Z" />
              <circle cx="12" cy="12" r="3" />
            </svg>
          }
        />
        <StatCard
          label="Click rate"
          value={`${t.clickRate}%`}
          sub={`${t.click_events} total clicks`}
          accent="mint"
          icon={
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M9 3l1.8 5.2L16 10l-5.2 1.8L9 17l-1.8-5.2L2 10l5.2-1.8L9 3Z" strokeLinejoin="round" />
              <path d="M18 14l.9 2.6L21.5 18l-2.6.9L18 21.5l-.9-2.6L14.5 18l2.6-.9L18 14Z" strokeLinejoin="round" />
            </svg>
          }
        />
        <StatCard
          label="Audience"
          value={t.recipients}
          sub={t.unsubscribed ? `${t.unsubscribed} unsubscribed` : "contacts"}
          accent="amber"
          icon={
            <svg viewBox="0 0 24 24" className="h-4.5 w-4.5" fill="none" stroke="currentColor" strokeWidth="1.8">
              <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" strokeLinecap="round" />
              <circle cx="9" cy="7" r="4" />
              <path d="M22 21v-2a4 4 0 0 0-3-3.87M16 3.13a4 4 0 0 1 0 7.75" strokeLinecap="round" />
            </svg>
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-5">
        <div className="card p-5 lg:col-span-3">
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold">Opens, last 14 days</h2>
            <span className="text-xs text-mist-500">{t.open_events} open events</span>
          </div>
          <Sparkline data={stats.daily} />
          {t.open_events > 0 && t.human_open_events < t.open_events && (
            <p className="mt-3 rounded-lg bg-ink-850 px-3 py-2 text-[11px] leading-relaxed text-mist-500">
              <span className="text-amber-400">{t.open_events - t.human_open_events}</span> of these
              opens came from privacy proxies (Gmail image proxy, Apple Mail Privacy Protection),
              which fire even when nobody read the email. Treat open rate as a directional signal —
              clicks are the hard proof.
            </p>
          )}
        </div>

        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-3 text-sm font-semibold">Live activity</h2>
          {stats.recent.length === 0 ? (
            <div className="grid h-32 place-items-center text-center text-xs text-mist-500">
              Nothing yet. Send a test email and open it —
              <br />
              you&apos;ll see it appear here.
            </div>
          ) : (
            <ul className="space-y-2.5">
              {stats.recent.slice(0, 6).map((e, i) => {
                const meta = eventMeta[e.type] ?? eventMeta.open;
                return (
                  <li key={i} className="flex items-start gap-2.5">
                    <Avatar label={e.email} size={28} />
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-[13px] leading-snug">
                        <span className="font-medium">{e.email.split("@")[0]}</span>{" "}
                        <span className="text-mist-500">{meta.verb}</span>{" "}
                        <Link
                          href={`/campaigns/${e.campaign_id}`}
                          className="text-mist-300 underline decoration-ink-600 underline-offset-2 hover:text-white"
                        >
                          {e.subject}
                        </Link>
                      </p>
                      <p className="text-[11px] text-mist-500">{timeAgo(e.created_at)}</p>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      <div className="card overflow-hidden">
        <div className="flex items-center justify-between border-b border-ink-700/70 px-5 py-3.5">
          <h2 className="text-sm font-semibold">Recent campaigns</h2>
          <Link href="/campaigns" className="text-xs text-brand-400 hover:text-brand-500">
            View all →
          </Link>
        </div>
        {!hasData ? (
          <div className="p-5">
            <EmptyState
              title="Send your first tracked email"
              body="Create a campaign, add a few recipients, and every open and click gets attributed to the exact person."
              action={
                <Link href="/campaigns/new" className="btn-primary">
                  Create a campaign
                </Link>
              }
            />
          </div>
        ) : (
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wider text-mist-500">
              <tr className="border-b border-ink-700/70">
                <th className="px-5 py-2.5 font-semibold">Subject</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 text-right font-semibold">Sent</th>
                <th className="px-3 py-2.5 text-right font-semibold">Opened</th>
                <th className="px-5 py-2.5 text-right font-semibold">Clicked</th>
              </tr>
            </thead>
            <tbody>
              {stats.campaigns.map((c) => (
                <tr key={c.id} className="border-b border-ink-800/60 last:border-0 hover:bg-ink-850/60">
                  <td className="px-5 py-3">
                    <Link href={`/campaigns/${c.id}`} className="font-medium hover:text-brand-400">
                      {c.subject}
                    </Link>
                    <div className="text-[11px] text-mist-500">
                      {c.sent_at ? `sent ${timeAgo(c.sent_at)}` : `created ${timeAgo(c.created_at)}`}
                    </div>
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={c.status === "sent" ? "success" : "neutral"}>{c.status}</Badge>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums text-mist-300">{c.sent}</td>
                  <td className="px-3 py-3 text-right tabular-nums">
                    <span className="text-brand-400">{c.opened}</span>
                    <span className="ml-1 text-[11px] text-mist-500">
                      {c.sent ? `${Math.round((c.opened / c.sent) * 100)}%` : ""}
                    </span>
                  </td>
                  <td className="px-5 py-3 text-right tabular-nums">
                    <span className="text-mint-400">{c.clicked}</span>
                    <span className="ml-1 text-[11px] text-mist-500">
                      {c.sent ? `${Math.round((c.clicked / c.sent) * 100)}%` : ""}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
    </div>
  );
}
