"use client";

import { useEffect, useState } from "react";
import { Badge } from "@/components/ui";

type Settings = {
  gmailUser: string | null;
  fromName: string | null;
  mailerConfigured: boolean;
  publicBaseUrl: string;
  appUrl: string;
  counts: Record<string, number>;
};

function Copy({ value }: { value: string }) {
  const [done, setDone] = useState(false);
  return (
    <button
      onClick={() => {
        navigator.clipboard?.writeText(value);
        setDone(true);
        setTimeout(() => setDone(false), 1500);
      }}
      className="shrink-0 rounded-lg border border-ink-600 px-2 py-1 text-[11px] text-mist-300 transition hover:border-brand-500 hover:text-white"
    >
      {done ? "Copied" : "Copy"}
    </button>
  );
}

export default function SettingsPage() {
  const [s, setS] = useState<Settings | null>(null);
  const [check, setCheck] = useState<{ running: boolean; ok?: boolean; error?: string }>({
    running: false,
  });

  useEffect(() => {
    fetch("/api/settings").then((r) => r.json()).then(setS);
  }, []);

  if (!s) return <p className="py-20 text-center text-sm text-mist-500">Loading…</p>;

  const envSnippet = `GMAIL_USER=${s.gmailUser || "you@gmail.com"}
GMAIL_APP_PASSWORD=your16charapppassword
GMAIL_FROM_NAME=${s.fromName || "Your Name"}
UNSUBSCRIBE_SECRET=${"a-permanent-random-string"}
PUBLIC_BASE_URL=${s.publicBaseUrl}`;

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Setup</h1>
        <p className="mt-1 text-sm text-mist-500">
          Two environment variables connect your Gmail. No Google Cloud project, no OAuth consent
          screen.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <div className="card space-y-3 p-5">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold">Gmail connection</h2>
            <Badge tone={s.mailerConfigured ? "success" : "danger"}>
              {s.mailerConfigured ? "connected" : "not configured"}
            </Badge>
          </div>
          <dl className="space-y-2 text-[13px]">
            <Row k="Sending as" v={s.gmailUser || "—"} />
            <Row k="From name" v={s.fromName || "—"} />
            <Row k="Tracking base URL" v={s.publicBaseUrl} mono />
          </dl>
          <button
            className="btn-ghost w-full text-xs"
            disabled={check.running}
            onClick={async () => {
              setCheck({ running: true });
              try {
                const res = await fetch("/api/settings", { method: "POST" });
                const data = await res.json();
                setCheck({ running: false, ok: res.ok, error: data.error });
              } catch (e) {
                setCheck({ running: false, ok: false, error: String(e) });
              }
            }}
          >
            {check.running ? "Testing login…" : "Test Gmail connection"}
          </button>

          {check.running === false && check.ok !== undefined && (
            <p
              className={`rounded-lg px-3 py-2 text-[11.5px] leading-relaxed ${
                check.ok ? "bg-mint-400/10 text-mint-400" : "bg-rose-400/10 text-rose-400"
              }`}
            >
              {check.ok
                ? "Login accepted — Gmail is reachable and ready to send."
                : check.error || "Could not connect."}
            </p>
          )}

          {!s.mailerConfigured && (
            <p className="rounded-lg bg-amber-400/10 px-3 py-2 text-[11.5px] leading-relaxed text-amber-200">
              Add <code>GMAIL_USER</code> and <code>GMAIL_APP_PASSWORD</code> to{" "}
              <code>.env.local</code>, then restart the server. Follow section 1 on the right.
            </p>
          )}
        </div>

        <div className="card p-5 lg:col-span-2">
          <h2 className="mb-1 text-sm font-semibold">1 · Create a Gmail App Password (2 minutes)</h2>
          <p className="mb-4 text-[12.5px] text-mist-500">
            An App Password is a one-off 16-character code that lets this app send mail as you,
            without ever handling your real Google password.
          </p>
          <ol className="space-y-3">
            {[
              <>
                Turn on 2-Step Verification if you haven&apos;t:{" "}
                <a
                  className="text-brand-400 underline"
                  href="https://myaccount.google.com/signinoptions/two-step-verification"
                  target="_blank"
                  rel="noreferrer"
                >
                  myaccount.google.com → Security
                </a>
              </>,
              <>
                Open{" "}
                <a
                  className="text-brand-400 underline"
                  href="https://myaccount.google.com/apppasswords"
                  target="_blank"
                  rel="noreferrer"
                >
                  myaccount.google.com/apppasswords
                </a>
                .
              </>,
              <>Name it <em>MailTracker</em> and click <em>Create</em>.</>,
              <>
                Copy the 16-character code (Google shows it once, spaces don&apos;t matter).
              </>,
              <>
                Put it in <code className="text-mist-200">.env.local</code> next to your Gmail
                address and restart the dev server.
              </>,
            ].map((t, i) => (
              <li key={i} className="flex gap-3 text-[12.5px] leading-relaxed">
                <span className="mt-0.5 grid h-5 w-5 shrink-0 place-items-center rounded-full bg-ink-700 text-[10px] font-semibold text-mist-300">
                  {i + 1}
                </span>
                <span className="text-mist-300">{t}</span>
              </li>
            ))}
          </ol>
          <p className="mt-4 rounded-lg bg-ink-850 px-3 py-2 text-[11px] leading-relaxed text-mist-500">
            No App Passwords option visible? It only appears when 2-Step Verification is on, and it
            is unavailable for Google Workspace accounts where the admin disabled it — in that case
            ask your admin, or use a personal Gmail account.
          </p>
        </div>
      </div>

      <div className="card p-5">
        <div className="mb-3 flex items-center justify-between">
          <h2 className="text-sm font-semibold">2 · Your .env.local</h2>
          <Copy value={envSnippet} />
        </div>
        <pre className="overflow-auto rounded-xl border border-ink-700 bg-ink-950/80 p-4 text-[12px] leading-relaxed text-mist-300">
          {envSnippet}
        </pre>
        <p className="mt-3 text-[11.5px] leading-relaxed text-mist-500">
          <strong className="text-mist-300">Tracking base URL</strong> is what gets embedded in
          emails, so it must be reachable by recipients. For local testing it&apos;s fine to set it
          to your preview URL — open tracking only works while the app is running.
        </p>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <div className="card p-5">
          <h2 className="mb-3 text-sm font-semibold">3 · Gmail sending limits</h2>
          <ul className="space-y-2 text-[12.5px] text-mist-500">
            <li>
              <span className="text-mist-100">500 recipients/day</span> for a free Gmail account,{" "}
              <span className="text-mist-100">2,000/day</span> for Google Workspace.
            </li>
            <li>Sends go out one by one, so a signed-in real account is friendlier than a blast.</li>
            <li>
              Keep the unsubscribe link in your template — it keeps complaint rates low and future
              emails out of spam.
            </li>
            <li>
              Google may ask you to confirm a login the first time. Send a test to yourself before a
              real batch.
            </li>
          </ul>
        </div>

        <div className="card p-5">
          <h2 className="mb-3 text-sm font-semibold">Your workspace</h2>
          <div className="grid grid-cols-2 gap-3">
            {[
              ["Contacts", s.counts.recipients],
              ["Campaigns", s.counts.campaigns],
              ["Emails sent", s.counts.sent],
              ["Open events", s.counts.opens],
              ["Click events", s.counts.clicks],
            ].map(([k, v]) => (
              <div key={String(k)} className="rounded-xl border border-ink-700 bg-ink-850/50 px-3 py-2.5">
                <p className="text-[11px] uppercase tracking-wider text-mist-500">{k}</p>
                <p className="text-lg font-semibold tabular-nums">{v as number}</p>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[11px] text-mist-500">
            Data lives in <code>data/mailtracker.db</code> (SQLite). Back up that one file to keep
            everything.
          </p>
        </div>
      </div>
    </div>
  );
}

function Row({ k, v, mono }: { k: string; v: string; mono?: boolean }) {
  return (
    <div className="flex items-baseline justify-between gap-3 border-b border-ink-800/60 pb-2 last:border-0">
      <dt className="text-mist-500">{k}</dt>
      <dd className={`truncate text-right text-mist-200 ${mono ? "font-mono text-[11px]" : ""}`}>{v}</dd>
    </div>
  );
}
