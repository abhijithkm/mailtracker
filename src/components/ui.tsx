"use client";

import { colorFor, initials } from "@/lib/ui";

export function StatCard({
  label,
  value,
  sub,
  accent = "brand",
  icon,
}: {
  label: string;
  value: string | number;
  sub?: string;
  accent?: "brand" | "mint" | "amber" | "rose";
  icon: React.ReactNode;
}) {
  const accents: Record<string, string> = {
    brand: "text-brand-400 bg-brand-500/10 border-brand-500/20",
    mint: "text-mint-400 bg-mint-400/10 border-mint-400/20",
    amber: "text-amber-400 bg-amber-400/10 border-amber-400/20",
    rose: "text-rose-400 bg-rose-400/10 border-rose-400/20",
  };
  return (
    <div className="card p-5">
      <div className="flex items-start justify-between">
        <div>
          <p className="text-xs font-semibold uppercase tracking-wider text-mist-500">{label}</p>
          <p className="mt-2 text-3xl font-semibold tracking-tight">{value}</p>
          {sub && <p className="mt-1 text-xs text-mist-500">{sub}</p>}
        </div>
        <span className={`grid h-9 w-9 place-items-center rounded-xl border ${accents[accent]}`}>
          {icon}
        </span>
      </div>
    </div>
  );
}

export function Avatar({ label, size = 34 }: { label: string; size?: number }) {
  return (
    <span
      className={`grid shrink-0 place-items-center rounded-full text-[11px] font-semibold ${colorFor(label)}`}
      style={{ width: size, height: size }}
    >
      {initials(label)}
    </span>
  );
}

export function EmptyState({
  title,
  body,
  action,
}: {
  title: string;
  body: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="card grid place-items-center px-6 py-14 text-center">
      <div className="mb-3 grid h-12 w-12 place-items-center rounded-2xl border border-ink-600 bg-ink-850 text-mist-500">
        <svg viewBox="0 0 24 24" className="h-5 w-5" fill="none" stroke="currentColor" strokeWidth="1.7">
          <rect x="3" y="5" width="18" height="14" rx="2.5" />
          <path d="M3 7l9 6 9-6" strokeLinecap="round" />
        </svg>
      </div>
      <h3 className="text-base font-semibold">{title}</h3>
      <p className="mt-1 max-w-sm text-sm text-mist-500">{body}</p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function Badge({ children, tone = "neutral" }: { children: React.ReactNode; tone?: string }) {
  const tones: Record<string, string> = {
    neutral: "bg-ink-700/60 text-mist-300",
    success: "bg-mint-400/15 text-mint-400",
    warn: "bg-amber-400/15 text-amber-400",
    danger: "bg-rose-400/15 text-rose-400",
    brand: "bg-brand-500/15 text-brand-400",
  };
  return <span className={`chip ${tones[tone] ?? tones.neutral}`}>{children}</span>;
}

export function Spinner() {
  return (
    <svg className="h-4 w-4 animate-spin" viewBox="0 0 24 24" fill="none">
      <circle cx="12" cy="12" r="9" stroke="currentColor" strokeOpacity=".25" strokeWidth="3" />
      <path d="M21 12a9 9 0 0 0-9-9" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
    </svg>
  );
}

export function Sparkline({ data }: { data: { day: string; opens: number; clicks: number }[] }) {
  if (!data.length) return <div className="h-24 grid place-items-center text-xs text-mist-500">No activity yet</div>;
  const max = Math.max(1, ...data.map((d) => d.opens));
  const w = 100 / Math.max(1, data.length - 1);
  return (
    <div className="relative">
      <svg viewBox="0 0 100 40" preserveAspectRatio="none" className="h-24 w-full">
        <defs>
          <linearGradient id="g1" x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="#5b7cfa" stopOpacity=".45" />
            <stop offset="100%" stopColor="#5b7cfa" stopOpacity="0" />
          </linearGradient>
        </defs>
        <path
          d={`M0,40 ${data.map((d, i) => `L${i * w},${40 - (d.opens / max) * 34}`).join(" ")} L100,40 Z`}
          fill="url(#g1)"
        />
        <path
          d={data.map((d, i) => `${i === 0 ? "M" : "L"}${i * w},${40 - (d.opens / max) * 34}`).join(" ")}
          fill="none"
          stroke="#7c9cff"
          strokeWidth="1.4"
          vectorEffect="non-scaling-stroke"
        />
      </svg>
      <div className="mt-1 flex justify-between text-[10px] text-mist-500">
        <span>{data[0]?.day.slice(5)}</span>
        <span>{data[data.length - 1]?.day.slice(5)}</span>
      </div>
    </div>
  );
}
