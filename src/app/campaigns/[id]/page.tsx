"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useState } from "react";
import { Avatar, Badge, StatCard } from "@/components/ui";
import { timeAgo } from "@/lib/ui";

type Send = {
  id: number;
  email: string;
  name: string;
  status: string;
  error: string | null;
  open_count: number;
  first_opened_at: string | null;
  last_opened_at: string | null;
  click_count: number;
  first_clicked_at: string | null;
  unsubscribed_at: string | null;
};

type Detail = {
  id: number;
  subject: string;
  status: string;
  html: string;
  sent_at: string | null;
  created_at: string;
  sends: Send[];
  timeline: { type: string; created_at: string; url: string | null; email: string }[];
};

export default function CampaignDetail() {
  const { id } = useParams<{ id: string }>();
  const [data, setData] = useState<Detail | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [showBody, setShowBody] = useState(false);

  useEffect(() => {
    const load = () =>
      fetch(`/api/campaigns/${id}`)
        .then((r) => (r.ok ? r.json() : Promise.reject("Campaign not found")))
        .then(setData)
        .catch((e) => setErr(String(e)));
    load();
    const t = setInterval(load, 12000);
    return () => clearInterval(t);
  }, [id]);

  if (err) return <p className="py-20 text-center text-sm text-rose-400">{err}</p>;
  if (!data) return <p className="py-20 text-center text-sm text-mist-500">Loading…</p>;

  const sent = data.sends.filter((s) => s.status === "sent").length;
  const opened = data.sends.filter((s) => s.open_count > 0).length;
  const clicked = data.sends.filter((s) => s.click_count > 0).length;
  const totalClicks = data.sends.reduce((n, s) => n + s.click_count, 0);
  const pct = (n: number) => (sent ? Math.round((n / sent) * 100) : 0);

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <Link href="/campaigns" className="text-sm text-mist-500 hover:text-white">
            ← Campaigns
          </Link>
          <h1 className="mt-1 text-2xl font-semibold tracking-tight">{data.subject}</h1>
          <p className="mt-1 text-sm text-mist-500">
            <Badge tone={data.status === "sent" ? "success" : "neutral"}>{data.status}</Badge>{" "}
            {data.sent_at ? `sent ${timeAgo(data.sent_at)}` : "not sent yet"} · auto-refreshing
          </p>
        </div>
        <button className="btn-ghost" onClick={() => setShowBody((v) => !v)}>
          {showBody ? "Hide body" : "View body"}
        </button>
      </div>

      {showBody && (
        <div className="card overflow-auto p-5">
          <div className="rounded-xl bg-white p-5" dangerouslySetInnerHTML={{ __html: data.html }} />
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <StatCard label="Delivered" value={sent} sub={`${data.sends.length} recipients`} icon={<Dot />} />
        <StatCard
          label="Opened"
          value={`${opened}`}
          sub={`${pct(opened)}% unique opens`}
          accent="brand"
          icon={<Dot />}
        />
        <StatCard
          label="Clicked"
          value={`${clicked}`}
          sub={`${totalClicks} total clicks`}
          accent="mint"
          icon={<Dot />}
        />
        <StatCard
          label="Unsubscribed"
          value={data.sends.filter((s) => s.unsubscribed_at).length}
          sub="kept out of future sends"
          accent="rose"
          icon={<Dot />}
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card overflow-hidden lg:col-span-2">
          <div className="border-b border-ink-700/70 px-5 py-3.5">
            <h2 className="text-sm font-semibold">Who opened &amp; clicked</h2>
          </div>
          {data.sends.length === 0 ? (
            <p className="px-5 py-10 text-center text-sm text-mist-500">
              No recipients yet — send this campaign from the composer.
            </p>
          ) : (
            <table className="w-full text-sm">
              <thead className="text-left text-[11px] uppercase tracking-wider text-mist-500">
                <tr className="border-b border-ink-700/70">
                  <th className="px-5 py-2.5 font-semibold">Recipient</th>
                  <th className="px-3 py-2.5 font-semibold">Engagement</th>
                  <th className="px-5 py-2.5 text-right font-semibold">Last activity</th>
                </tr>
              </thead>
              <tbody>
                {data.sends.map((s) => (
                  <tr key={s.id} className="border-b border-ink-800/60 last:border-0 hover:bg-ink-850/50">
                    <td className="px-5 py-3">
                      <div className="flex items-center gap-2.5">
                        <Avatar label={s.name || s.email} />
                        <div className="min-w-0">
                          <p className="truncate font-medium">{s.name || s.email.split("@")[0]}</p>
                          <p className="truncate text-[11px] text-mist-500">{s.email}</p>
                        </div>
                      </div>
                    </td>
                    <td className="px-3 py-3">
                      <div className="flex flex-wrap items-center gap-1.5">
                        {s.status === "failed" && <Badge tone="danger">failed</Badge>}
                        {s.status === "pending" && <Badge tone="warn">queued</Badge>}
                        {s.open_count > 0 ? (
                          <Badge tone="brand">
                            opened {s.open_count}×
                          </Badge>
                        ) : (
                          s.status === "sent" && <Badge tone="neutral">not opened</Badge>
                        )}
                        {s.click_count > 0 && (
                          <Badge tone="success">
                            clicked {s.click_count}×
                          </Badge>
                        )}
                        {s.unsubscribed_at && <Badge tone="danger">unsubscribed</Badge>}
                      </div>
                      {s.error && (
                        <p className="mt-1 max-w-[380px] truncate text-[10.5px] text-rose-400/80">
                          {s.error}
                        </p>
                      )}
                    </td>
                    <td className="px-5 py-3 text-right text-xs text-mist-500">
                      {timeAgo(s.last_opened_at || s.first_clicked_at || s.first_opened_at)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>

        <div className="card overflow-hidden">
          <div className="border-b border-ink-700/70 px-5 py-3.5">
            <h2 className="text-sm font-semibold">Activity timeline</h2>
          </div>
          <div className="max-h-[420px] overflow-auto px-5 py-4">
            {data.timeline.length === 0 ? (
              <p className="py-8 text-center text-xs text-mist-500">
                No activity yet. Opens appear here the moment the pixel loads.
              </p>
            ) : (
              <ol className="relative space-y-3.5 border-l border-ink-700 pl-4">
                {data.timeline.map((e, i) => (
                  <li key={i} className="relative">
                    <span
                      className={`absolute -left-[21px] top-1 h-2.5 w-2.5 rounded-full ring-4 ring-ink-900 ${
                        e.type === "click"
                          ? "bg-mint-400"
                          : e.type === "open"
                            ? "bg-brand-500"
                            : "bg-rose-400"
                      }`}
                    />
                    <p className="text-[12.5px] leading-snug">
                      <span className="font-medium">{e.email.split("@")[0]}</span>{" "}
                      <span className="text-mist-500">
                        {e.type === "open" ? "opened it" : e.type === "click" ? "clicked" : e.type}
                      </span>
                    </p>
                    {e.url && (
                      <p className="truncate text-[11px] text-mint-400/80">{e.url}</p>
                    )}
                    <p className="text-[10.5px] text-mist-500">{timeAgo(e.created_at)}</p>
                  </li>
                ))}
              </ol>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}

function Dot() {
  return (
    <svg viewBox="0 0 24 24" className="h-4 w-4" fill="none" stroke="currentColor" strokeWidth="1.8">
      <circle cx="12" cy="12" r="8" />
      <circle cx="12" cy="12" r="3" fill="currentColor" stroke="none" />
    </svg>
  );
}
