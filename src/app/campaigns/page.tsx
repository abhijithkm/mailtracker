"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge, EmptyState } from "@/components/ui";
import { timeAgo } from "@/lib/ui";

type Row = {
  id: number;
  subject: string;
  status: string;
  created_at: string;
  sent_at: string | null;
  sent_count: number;
  opened_count: number;
  clicked_count: number;
  failed_count: number;
};

export default function CampaignsPage() {
  const [rows, setRows] = useState<Row[] | null>(null);

  useEffect(() => {
    fetch("/api/campaigns").then((r) => r.json()).then(setRows);
  }, []);

  return (
    <div className="space-y-5">
      <div className="flex items-end justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold tracking-tight">Campaigns</h1>
          <p className="mt-1 text-sm text-mist-500">Every email you&apos;ve sent, with engagement per recipient.</p>
        </div>
        <Link href="/campaigns/new" className="btn-primary">
          New campaign
        </Link>
      </div>

      {!rows ? (
        <p className="py-16 text-center text-sm text-mist-500">Loading…</p>
      ) : rows.length === 0 ? (
        <EmptyState
          title="No campaigns yet"
          body="Write your first email, add a test send to yourself, and watch the opens come in."
          action={
            <Link href="/campaigns/new" className="btn-primary">
              Create a campaign
            </Link>
          }
        />
      ) : (
        <div className="card overflow-hidden">
          <table className="w-full text-sm">
            <thead className="text-left text-[11px] uppercase tracking-wider text-mist-500">
              <tr className="border-b border-ink-700/70">
                <th className="px-5 py-2.5 font-semibold">Subject</th>
                <th className="px-3 py-2.5 font-semibold">Status</th>
                <th className="px-3 py-2.5 text-right font-semibold">Sent</th>
                <th className="px-3 py-2.5 text-right font-semibold">Opens</th>
                <th className="px-3 py-2.5 text-right font-semibold">Clicks</th>
                <th className="px-5 py-2.5 text-right font-semibold">Created</th>
              </tr>
            </thead>
            <tbody>
              {rows.map((c) => (
                <tr key={c.id} className="border-b border-ink-800/60 last:border-0 hover:bg-ink-850/60">
                  <td className="px-5 py-3">
                    <Link href={`/campaigns/${c.id}`} className="font-medium hover:text-brand-400">
                      {c.subject}
                    </Link>
                    {c.failed_count > 0 && (
                      <span className="ml-2 text-[11px] text-rose-400">{c.failed_count} failed</span>
                    )}
                  </td>
                  <td className="px-3 py-3">
                    <Badge tone={c.status === "sent" ? "success" : "neutral"}>{c.status}</Badge>
                  </td>
                  <td className="px-3 py-3 text-right tabular-nums">{c.sent_count}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-brand-400">{c.opened_count}</td>
                  <td className="px-3 py-3 text-right tabular-nums text-mint-400">{c.clicked_count}</td>
                  <td className="px-5 py-3 text-right text-xs text-mist-500">{timeAgo(c.created_at)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
