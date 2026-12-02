"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { Avatar, Badge, Spinner } from "@/components/ui";

type ListRow = { id: number; name: string; member_count: number; created_at: string };

/** Turns the API's { added, rejected } into a one-line human note. */
function skipped(data: { added?: number; rejected?: string[] }) {
  const rejected = data?.rejected ?? [];
  if (rejected.length) {
    return {
      ok: false,
      text: `Skipped ${rejected.length} unreadable ${
        rejected.length === 1 ? "entry" : "entries"
      }: ${rejected.slice(0, 3).join(", ")}${rejected.length > 3 ? "…" : ""}`,
    };
  }
  return null;
}
type Member = { id: number; email: string; name: string };

export default function ListsPage() {
  const [lists, setLists] = useState<ListRow[]>([]);
  const [selected, setSelected] = useState<number | null>(null);
  const [detail, setDetail] = useState<{ name: string; members: Member[] } | null>(null);
  const [newName, setNewName] = useState("");
  const [bulk, setBulk] = useState("");
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<{ ok: boolean; text: string } | null>(null);

  const loadLists = () => fetch("/api/lists").then((r) => r.json()).then(setLists);

  const loadDetail = (id: number) =>
    fetch(`/api/lists/${id}`)
      .then((r) => r.json())
      .then((d) => setDetail({ name: d.name, members: d.members }));

  useEffect(() => {
    loadLists();
  }, []);

  useEffect(() => {
    if (selected) loadDetail(selected);
    else setDetail(null);
  }, [selected]);

  async function createList() {
    if (!newName.trim()) return;
    setBusy(true);
    try {
      const res = await fetch("/api/lists", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ name: newName, emails: bulk }),
      });
      const data = await res.json();
      setNewName("");
      setBulk("");
      setNote(skipped(data));
      await loadLists();
      setSelected(data.id);
    } finally {
      setBusy(false);
    }
  }

  async function addMembers() {
    if (!selected || !bulk.trim()) return;
    setBusy(true);
    try {
      const res = await fetch(`/api/lists/${selected}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ emails: bulk }),
      });
      setNote(skipped(await res.json()));
      setBulk("");
      await loadLists();
      await loadDetail(selected);
    } finally {
      setBusy(false);
    }
  }

  async function removeMember(memberId: number) {
    if (!selected) return;
    await fetch(`/api/lists/${selected}?memberId=${memberId}`, { method: "DELETE" });
    await loadLists();
    await loadDetail(selected);
  }

  async function deleteList(id: number) {
    if (!confirm("Delete this list? Contacts stay in your audience.")) return;
    await fetch(`/api/lists/${id}`, { method: "DELETE" });
    setSelected(null);
    await loadLists();
  }

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-2xl font-semibold tracking-tight">Lists</h1>
        <p className="mt-1 text-sm text-mist-500">
          Groups of contacts you send to. Paste addresses in any format — commas, spaces or one per
          line.
        </p>
      </div>

      <div className="grid gap-5 lg:grid-cols-5">
        <div className="space-y-4 lg:col-span-2">
          <div className="card space-y-3 p-5">
            <div>
              <label className="label">New list</label>
              <input
                className="input"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder="Newsletter — December"
                onKeyDown={(e) => e.key === "Enter" && createList()}
              />
            </div>
            <div>
              <label className="label">Contacts (optional)</label>
              <textarea
                className="input min-h-[90px]"
                value={bulk}
                onChange={(e) => setBulk(e.target.value)}
                placeholder="ada@example.com, grace@example.com"
              />
            </div>
            <button className="btn-primary w-full" onClick={createList} disabled={busy}>
              {busy ? <Spinner /> : null} Create list
            </button>
          </div>

          <div className="card divide-y divide-ink-800/70 overflow-hidden">
            {lists.length === 0 && (
              <p className="px-5 py-8 text-center text-sm text-mist-500">No lists yet.</p>
            )}
            {lists.map((l) => (
              <button
                key={l.id}
                onClick={() => setSelected(l.id)}
                className={`flex w-full items-center justify-between px-4 py-3 text-left transition ${
                  selected === l.id ? "bg-ink-800/80" : "hover:bg-ink-850/70"
                }`}
              >
                <div>
                  <p className="text-sm font-medium">{l.name}</p>
                  <p className="text-[11px] text-mist-500">{l.member_count} contacts</p>
                </div>
                <span className="text-mist-500">→</span>
              </button>
            ))}
          </div>
        </div>

        <div className="card min-h-[300px] lg:col-span-3">
          {!selected ? (
            <div className="grid h-full place-items-center px-6 py-16 text-center">
              <div>
                <p className="text-sm font-medium">Select a list</p>
                <p className="mt-1 text-xs text-mist-500">Members and send options show up here.</p>
              </div>
            </div>
          ) : (
            <>
              <div className="flex items-center justify-between border-b border-ink-700/70 px-5 py-3.5">
                <div>
                  <h2 className="text-sm font-semibold">{detail?.name ?? "…"}</h2>
                  <p className="text-[11px] text-mist-500">{detail?.members.length ?? 0} contacts</p>
                </div>
                <div className="flex gap-2">
                  <Link href={`/campaigns/new?list=${selected}`} className="btn-ghost !px-3 !py-1.5 text-xs">
                    Send to this list
                  </Link>
                  <button
                    className="btn-ghost !px-3 !py-1.5 text-xs !text-rose-400 hover:!border-rose-400/40"
                    onClick={() => deleteList(selected)}
                  >
                    Delete
                  </button>
                </div>
              </div>

              {note && (
            <p
              className={`border-b border-ink-700/70 px-5 py-2.5 text-[12px] ${
                note.ok ? "bg-mint-400/10 text-mint-400" : "bg-amber-400/10 text-amber-200"
              }`}
            >
              {note.text}
            </p>
          )}

          <div className="space-y-2 border-b border-ink-700/70 p-4">
                <textarea
                  className="input min-h-[70px]"
                  value={bulk}
                  onChange={(e) => setBulk(e.target.value)}
                  placeholder="Add more: ada@example.com, grace@example.com"
                />
                <button className="btn-ghost w-full text-xs" onClick={addMembers} disabled={busy}>
                  Add to list
                </button>
              </div>

              <ul className="max-h-[380px] divide-y divide-ink-800/60 overflow-auto">
                {detail?.members.length === 0 && (
                  <li className="px-5 py-8 text-center text-xs text-mist-500">
                    No contacts yet — paste some above.
                  </li>
                )}
                {detail?.members.map((m) => (
                  <li key={m.id} className="flex items-center gap-2.5 px-4 py-2.5">
                    <Avatar label={m.name || m.email} size={28} />
                    <span className="min-w-0 flex-1 truncate text-[13px]">{m.email}</span>
                    <Badge tone="neutral">{m.name || "—"}</Badge>
                    <button
                      onClick={() => removeMember(m.id)}
                      className="text-xs text-mist-500 hover:text-rose-400"
                      title="Remove from list"
                    >
                      ✕
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
