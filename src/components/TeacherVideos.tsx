"use client";
import { useCallback, useEffect, useState } from "react";
import { api, type PassageSummary } from "@/lib/client";
import ResourceForm from "./ResourceForm";
import { Btn, Busy, Card, Empty, ErrorNote, Pill } from "./ui";

type R = { id: string; url: string; title: string; startSec: number | null; endSec: number | null; textSolution: string; status: string; tag: string | null; addedBy: string; mine: boolean };
const fmt = (s: number | null) => (s === null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

/** Curated videos with a text solution for a passage: add links, review student suggestions. */
export default function TeacherVideos({ passage }: { passage: PassageSummary }) {
  const [rs, setRs] = useState<R[] | null>(null);
  const [tags, setTags] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setRs((await api<{ resources: R[] }>(`/api/resources?passageId=${passage.id}`)).resources);
      const p = await api<{ paragraphs: { tags: { tag: string }[] }[] }>(`/api/paragraphs?passageId=${passage.id}`);
      setTags([...new Set(p.paragraphs.flatMap((x) => x.tags.map((t) => t.tag)))]);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [passage.id]);
  useEffect(() => {
    void load();
  }, [load]);
  const send = (m: string, u: string, b?: unknown) => api<unknown>(u, { method: m, headers: { "Content-Type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <Card title="Add a video or link">
        <p className="mb-2 text-sm text-slate-600">Only the link is stored. Every link needs a written solution so students can learn from the text even without the video.</p>
        <ResourceForm passageId={passage.id} tags={tags} onAdded={() => { setMsg("Added."); void load(); }} />
        {msg && <p className="mt-2 text-sm text-accent-deep">{msg}</p>}
      </Card>
      <Card title="Links for this passage">
        <ErrorNote message={error} />
        {!rs ? <Busy label="Loading…" /> : rs.length === 0 ? <Empty>No links yet.</Empty> : (
          <ul className="divide-y divide-line">
            {rs.map((r) => (
              <li key={r.id} className="py-3 text-sm">
                <p className="flex flex-wrap items-center gap-2">
                  <a className="font-medium text-accent underline underline-offset-2" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a>
                  {r.startSec !== null && <span className="text-slate-600">{fmt(r.startSec)}{r.endSec !== null && `–${fmt(r.endSec)}`}</span>}
                  {r.tag && <Pill>{r.tag}</Pill>}
                  <Pill tone={r.status === "approved" ? "good" : r.status === "pending" ? "warn" : "bad"}>{r.status}</Pill>
                  <span className="text-xs text-slate-500">by {r.addedBy}</span>
                </p>
                <p className="mt-1 whitespace-pre-wrap text-slate-700">{r.textSolution}</p>
                <div className="mt-1.5 flex gap-2">
                  {r.status !== "approved" && <Btn onClick={() => run(() => send("PATCH", `/api/resources/${r.id}`, { status: "approved" }))}>Approve</Btn>}
                  {r.status === "pending" && <Btn variant="ghost" onClick={() => run(() => send("PATCH", `/api/resources/${r.id}`, { status: "rejected" }))}>Reject</Btn>}
                  <Btn variant="ghost" onClick={() => run(() => send("DELETE", `/api/resources/${r.id}`))}>Delete</Btn>
                </div>
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}
