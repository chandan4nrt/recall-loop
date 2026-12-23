"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, pct, post, type PassageSummary } from "@/lib/client";
import { Btn, Busy, Card, Empty, ErrorNote, inputCls, Pill } from "./ui";

type Node = { id: string; title: string; summary: string; chapterTitle: string };
type Link = { id: string; text: string; score: number; a: { id: string; title: string; chapterTitle: string }; b: { id: string; title: string; chapterTitle: string } };
type Data = { suggestions: { a: Node; b: Node }[]; links: Link[]; hasIdeas?: boolean };

/** "You can only connect the dots looking backwards": link ideas across chapters and watch the map grow. */
export default function ConnectDots({ passage }: { passage: PassageSummary }) {
  const [d, setD] = useState<Data | null>(null);
  const [text, setText] = useState<Record<string, string>>({});
  const [res, setRes] = useState<Record<string, { score: number; valid: boolean; explanation: string; strongerLink: string }>>({});
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      setD(await api<Data>(`/api/dots?passageId=${passage.id}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [passage.id]);
  useEffect(() => {
    void load();
  }, [load]);

  async function submit(a: Node, b: Node) {
    const key = a.id + b.id;
    setBusy(key);
    setError(null);
    try {
      const r = await post<{ score: number; valid: boolean; explanation: string; strongerLink: string }>("/api/dots", { nodeA: a.id, nodeB: b.id, link: text[key] ?? "" });
      setRes((x) => ({ ...x, [key]: r }));
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (!d) return error ? <ErrorNote message={error} /> : <Busy label="Looking for ideas to connect…" />;
  return (
    <>
      <Card title="Connect the dots">
        <p className="text-sm text-slate-600">Pick two ideas from different chapters and say in a sentence how they connect. Good links build your map below.</p>
      </Card>

      {d.suggestions.length === 0 ? (
        <Empty>
          {d.hasIdeas === false
            ? "Ideas for this page are not ready yet. Open Read for this page once, then try Connect the dots again."
            : "No pairs to suggest yet. Add another chapter in the same subject and ideas that look alike will show up here."}
        </Empty>
      ) : (
        d.suggestions.map(({ a, b }) => {
          const key = a.id + b.id;
          const r = res[key];
          return (
            <Card key={key}>
              <div className="grid gap-3 text-sm sm:grid-cols-2">
                <div className="rounded-md bg-desk p-3"><p className="text-xs text-slate-500">{a.chapterTitle}</p><p className="font-medium">{a.title}</p><p className="text-slate-700">{a.summary}</p></div>
                <div className="rounded-md bg-desk p-3"><p className="text-xs text-slate-500">{b.chapterTitle}</p><p className="font-medium">{b.title}</p><p className="text-slate-700">{b.summary}</p></div>
              </div>
              <textarea className={`${inputCls} mt-3`} rows={2} placeholder="How are these two ideas connected?" value={text[key] ?? ""} onChange={(e) => setText({ ...text, [key]: e.target.value })} aria-label="Your link" />
              {r && (
                <p className="mt-2 text-sm"><Pill tone={r.score >= 0.6 ? "good" : "warn"}>{pct(r.score)}</Pill> {r.explanation}{r.strongerLink && <span className="text-slate-600"> A stronger link: {r.strongerLink}</span>}</p>
              )}
              <div className="mt-2"><Btn disabled={busy !== null || (text[key] ?? "").trim().length < 15} onClick={() => submit(a, b)}>{busy === key ? "Checking…" : "Check my link"}</Btn></div>
            </Card>
          );
        })
      )}
      <ErrorNote message={error} />

      <Card title="Your map">
        {d.links.length === 0 ? <p className="text-sm text-slate-600">Your connections will appear here.</p> : (
          <>
            <DotMap links={d.links} />
            <ul className="mt-3 space-y-2 text-sm">
              {d.links.map((l) => <li key={l.id}><span className="font-medium">{l.a.title}</span> <span className="text-slate-500">({l.a.chapterTitle})</span> ↔ <span className="font-medium">{l.b.title}</span> <span className="text-slate-500">({l.b.chapterTitle})</span> <Pill tone={l.score >= 0.6 ? "good" : "warn"}>{pct(l.score)}</Pill><br /><span className="text-slate-600">{l.text}</span></li>)}
            </ul>
          </>
        )}
      </Card>
    </>
  );
}

function DotMap({ links }: { links: Link[] }) {
  const nodes = useMemo(() => {
    const m = new Map<string, { id: string; title: string; chapter: string }>();
    for (const l of links) {
      m.set(l.a.id, { id: l.a.id, title: l.a.title, chapter: l.a.chapterTitle });
      m.set(l.b.id, { id: l.b.id, title: l.b.title, chapter: l.b.chapterTitle });
    }
    return [...m.values()].sort((x, y) => x.chapter.localeCompare(y.chapter));
  }, [links]);
  const W = 640, H = 340, cx = W / 2, cy = H / 2, rx = 240, ry = 120;
  const pos = new Map(nodes.map((n, i) => [n.id, { x: cx + rx * Math.cos((2 * Math.PI * i) / nodes.length - Math.PI / 2), y: cy + ry * Math.sin((2 * Math.PI * i) / nodes.length - Math.PI / 2) }]));
  const chapters = [...new Set(nodes.map((n) => n.chapter))];
  const colors = ["#0f766e", "#7c3aed", "#b45309", "#2563eb", "#be123c"];
  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full" role="img" aria-label={`Map of ${links.length} connections between ${nodes.length} ideas`}>
      {links.map((l) => { const a = pos.get(l.a.id)!, b = pos.get(l.b.id)!; return <line key={l.id} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={l.score >= 0.6 ? "#0f766e" : "#c9a227"} strokeWidth={1 + 2 * l.score} strokeDasharray={l.score >= 0.6 ? undefined : "4 3"} opacity={0.8} />; })}
      {nodes.map((n) => { const p = pos.get(n.id)!; const c = colors[chapters.indexOf(n.chapter) % colors.length]; return (
        <g key={n.id}><circle cx={p.x} cy={p.y} r={7} fill={c} /><text x={p.x} y={p.y + (p.y > cy ? 20 : -12)} textAnchor="middle" fontSize="11" fill="#1c2733">{n.title.length > 22 ? n.title.slice(0, 21) + "…" : n.title}</text></g>
      ); })}
    </svg>
  );
}
