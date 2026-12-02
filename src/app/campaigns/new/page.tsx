"use client";

import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import { Suspense, useEffect, useMemo, useState } from "react";
import { Spinner } from "@/components/ui";

type ListRow = { id: number; name: string; member_count: number };

const STARTER = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;font-size:15px;line-height:1.65;color:#1f2430">
  <p>Hi {{name}},</p>
  <p>Quick note — I put together a short overview of what we discussed. It takes
     about two minutes to read.</p>
  <p><a href="https://example.com">Read the overview &rarr;</a></p>
  <p>If it's useful, just reply and let me know.</p>
  <p>Best,<br/>Alex</p>
  <p style="font-size:12px;color:#8a93b2">
    Don't want these emails? <a href="{{unsubscribe_url}}">Unsubscribe</a>.
  </p>
</div>`;

function ComposerInner() {
  const router = useRouter();
  const params = useSearchParams();
  const initialList = params.get("list");

  const [subject, setSubject] = useState("");
  const [html, setHtml] = useState(STARTER);
  const [fromName, setFromName] = useState("");
  const [listId, setListId] = useState<string>(initialList ?? "");
  const [trackOpens, setTrackOpens] = useState(true);
  const [trackClicks, setTrackClicks] = useState(true);
  const [lists, setLists] = useState<ListRow[]>([]);
  const [tab, setTab] = useState<"write" | "preview">("write");
  const [busy, setBusy] = useState<null | "save" | "test" | "send">(null);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [testTo, setTestTo] = useState("");
  const [savedId, setSavedId] = useState<number | null>(null);
  const [configured, setConfigured] = useState<boolean | null>(null);

  useEffect(() => {
    fetch("/api/lists").then((r) => r.json()).then(setLists).catch(() => {});
    fetch("/api/settings")
      .then((r) => r.json())
      .then((s) => {
        setConfigured(s.mailerConfigured);
        setFromName((f) => f || s.fromName || "");
        setTestTo((t) => t || s.gmailUser || "");
      })
      .catch(() => {});
  }, []);

  const selectedList = lists.find((l) => String(l.id) === listId);

  // The preview mirrors what a recipient actually receives (merge tags filled,
  // pixel stripped so it doesn't fire while you type).
  const previewHtml = useMemo(() => {
    return html
      .replaceAll("{{name}}", "Jordan")
      .replaceAll("{{email}}", "jordan@example.com")
      .replaceAll("{{unsubscribe_url}}", "#unsubscribe");
  }, [html]);

  async function save(): Promise<number | null> {
    if (!subject.trim() || !html.trim()) {
      setMsg({ ok: false, text: "Add a subject and a body first." });
      return null;
    }
    const res = await fetch("/api/campaigns", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        subject,
        html,
        fromName,
        listId: listId ? Number(listId) : null,
        trackOpens,
        trackClicks,
      }),
    });
    const data = await res.json();
    if (!res.ok) {
      setMsg({ ok: false, text: data.error || "Could not save" });
      return null;
    }
    setSavedId(data.id);
    return data.id;
  }

  async function sendTest() {
    setBusy("test");
    setMsg(null);
    try {
      const id = savedId ?? (await save());
      if (!id) return;
      if (!testTo) {
        setMsg({ ok: false, text: "Enter an address to send the test to." });
        return;
      }
      const res = await fetch("/api/send-test", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ campaignId: id, to: testTo }),
      });
      const data = await res.json();
      setMsg(
        res.ok
          ? {
              ok: true,
              text: `Test sent to ${testTo}. Open it on your phone — the pixel and the wrapped links report back to campaign #${savedId} live.`,
            }
          : { ok: false, text: data.error || "Test failed" }
      );
    } finally {
      setBusy(null);
    }
  }

  async function sendAll() {
    if (!listId) {
      setMsg({ ok: false, text: "Pick a recipient list before sending." });
      return;
    }
    const count = selectedList?.member_count ?? 0;
    if (!confirm(`Send this to all ${count} people in "${selectedList?.name}"?`)) return;
    setBusy("send");
    setMsg(null);
    try {
      const id = savedId ?? (await save());
      if (!id) return;
      const res = await fetch(`/api/campaigns/${id}/send`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({}),
      });
      const data = await res.json();
      if (!res.ok) {
        setMsg({ ok: false, text: data.error || "Send failed" });
        return;
      }
      setMsg({ ok: true, text: `Delivered to ${data.sent} people.` });
      router.push(`/campaigns/${id}`);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-5">
      <div className="flex items-center gap-3">
        <Link href="/campaigns" className="text-sm text-mist-500 hover:text-white">
          ← Campaigns
        </Link>
        <span className="text-mist-600">/</span>
        <h1 className="text-lg font-semibold">New campaign</h1>
      </div>

      {configured === false && (
        <div className="rounded-xl border border-amber-400/30 bg-amber-400/10 px-4 py-3 text-sm text-amber-200">
          Gmail isn&apos;t connected yet — you can write and preview now, but sending needs two env
          vars.{" "}
          <Link href="/settings" className="font-semibold underline">
            Open setup
          </Link>
        </div>
      )}

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="card space-y-4 p-5 lg:col-span-3">
          <div>
            <label className="label">Subject</label>
            <input
              className="input"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Quick question about the proposal"
            />
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <div>
              <label className="label">From name</label>
              <input
                className="input"
                value={fromName}
                onChange={(e) => setFromName(e.target.value)}
                placeholder="Alex from Acme"
              />
            </div>
            <div>
              <label className="label">Recipient list</label>
              <select className="input" value={listId} onChange={(e) => setListId(e.target.value)}>
                <option value="">Choose a list…</option>
                {lists.map((l) => (
                  <option key={l.id} value={l.id}>
                    {l.name} ({l.member_count})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div>
            <div className="mb-1.5 flex items-center justify-between">
              <label className="label mb-0">Body (HTML)</label>
              <div className="flex rounded-lg border border-ink-600 p-0.5">
                {(["write", "preview"] as const).map((t) => (
                  <button
                    key={t}
                    onClick={() => setTab(t)}
                    className={`rounded-md px-2.5 py-1 text-[11px] capitalize ${
                      tab === t ? "bg-ink-700 text-white" : "text-mist-500 hover:text-mist-300"
                    }`}
                  >
                    {t}
                  </button>
                ))}
              </div>
            </div>
            {tab === "write" ? (
              <textarea
                className="input min-h-[300px] font-mono text-[12.5px] leading-relaxed"
                value={html}
                onChange={(e) => setHtml(e.target.value)}
                spellCheck={false}
              />
            ) : (
              <div className="min-h-[300px] overflow-auto rounded-xl border border-ink-600 bg-white p-5">
                <div dangerouslySetInnerHTML={{ __html: previewHtml }} />
              </div>
            )}
            <p className="mt-1.5 text-[11px] text-mist-500">
              Merge tags: <code className="text-mist-300">{"{{name}}"}</code>,{" "}
              <code className="text-mist-300">{"{{email}}"}</code>,{" "}
              <code className="text-mist-300">{"{{unsubscribe_url}}"}</code>
            </p>
          </div>

          <div className="space-y-2 rounded-xl border border-ink-700 bg-ink-850/60 p-3.5">
            <Toggle
              checked={trackOpens}
              onChange={setTrackOpens}
              title="Track opens"
              desc="Adds an invisible 1×1 pixel to each email"
            />
            <Toggle
              checked={trackClicks}
              onChange={setTrackClicks}
              title="Track clicks"
              desc="Rewrites links to record who clicked, then redirects"
            />
          </div>

          {msg && (
            <p
              className={`rounded-xl px-3.5 py-2.5 text-sm ${
                msg.ok
                  ? "bg-mint-400/10 text-mint-400"
                  : "bg-rose-400/10 text-rose-400"
              }`}
            >
              {msg.text}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-2 border-t border-ink-700/70 pt-4">
            <button className="btn-primary" onClick={sendAll} disabled={busy !== null}>
              {busy === "send" ? <Spinner /> : null}
              Send to {selectedList ? `${selectedList.member_count} people` : "list"}
            </button>
            <button className="btn-ghost" onClick={sendTest} disabled={busy !== null}>
              {busy === "test" ? <Spinner /> : null}
              Send a test
            </button>
            <input
              className="input !w-auto min-w-[210px] flex-1"
              value={testTo}
              onChange={(e) => setTestTo(e.target.value)}
              placeholder="you@gmail.com"
            />
          </div>
        </div>

        <div className="space-y-4 lg:col-span-2">
          <div className="card p-5">
            <h2 className="mb-3 text-sm font-semibold">How tracking works here</h2>
            <ol className="space-y-3 text-[12.5px] leading-relaxed text-mist-500">
              <li>
                <span className="font-semibold text-mist-100">1. Unique email per person.</span> Each
                recipient gets their own copy with a unique token in the pixel and links.
              </li>
              <li>
                <span className="font-semibold text-mist-100">2. Open = pixel load.</span> When the
                image is fetched, we log who and when.
              </li>
              <li>
                <span className="font-semibold text-mist-100">3. Click = redirect.</span> Links point
                at your domain, get logged, then bounce to the real URL.
              </li>
            </ol>
            <p className="mt-3 rounded-lg bg-ink-850 px-3 py-2 text-[11px] leading-relaxed text-mist-500">
              Opens are best-effort: Gmail&apos;s image proxy and Apple&apos;s Mail Privacy
              Protection can fire the pixel without a human reading. Clicks are reliable.
            </p>
          </div>

          <div className="card p-5">
            <h2 className="mb-3 text-sm font-semibold">Checklist before sending</h2>
            <ul className="space-y-2 text-[12.5px]">
              {[
                ["Gmail connected", configured === true, "/settings"],
                ["Recipient list created", lists.length > 0, "/lists"],
                ["List selected", Boolean(listId), null],
                ["Subject written", subject.trim().length > 0, null],
                ["Unsubscribe link included", html.includes("{{unsubscribe_url}}"), null],
              ].map(([label, done, href], i) => (
                <li key={i} className="flex items-center gap-2">
                  <span
                    className={`grid h-4 w-4 place-items-center rounded-full text-[9px] ${
                      done ? "bg-mint-400/20 text-mint-400" : "bg-ink-700 text-mist-500"
                    }`}
                  >
                    {done ? "✓" : "·"}
                  </span>
                  {href ? (
                    <Link href={href as string} className="text-mist-300 hover:text-white">
                      {label as string}
                    </Link>
                  ) : (
                    <span className={done ? "text-mist-300" : "text-mist-500"}>{label as string}</span>
                  )}
                </li>
              ))}
            </ul>
          </div>
        </div>
      </div>
    </div>
  );
}

function Toggle({
  checked,
  onChange,
  title,
  desc,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  title: string;
  desc: string;
}) {
  return (
    <button
      type="button"
      onClick={() => onChange(!checked)}
      className="flex w-full items-center gap-3 text-left"
    >
      <span
        className={`relative h-5 w-9 shrink-0 rounded-full transition ${
          checked ? "bg-brand-500" : "bg-ink-600"
        }`}
      >
        <span
          className={`absolute top-0.5 h-4 w-4 rounded-full bg-white transition-all ${
            checked ? "left-4.5" : "left-0.5"
          }`}
        />
      </span>
      <span className="min-w-0">
        <span className="block text-[13px] font-medium text-mist-100">{title}</span>
        <span className="block text-[11px] text-mist-500">{desc}</span>
      </span>
    </button>
  );
}

export default function NewCampaignPage() {
  return (
    <Suspense fallback={<div className="py-20 text-center text-sm text-mist-500">Loading…</div>}>
      <ComposerInner />
    </Suspense>
  );
}
