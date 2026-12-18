"use client";
import { useEffect, useMemo, useState } from "react";
import { api, type PassageSummary } from "@/lib/client";
import { Busy, Btn, Card, Empty, ErrorNote, Pill } from "./ui";

type Node = { id: string; label: string; parent: string | null; blank?: boolean };
type Concept = {
  id: string; subject: string; topic: string; paragraph: string;
  hierarchy: Node[]; blankOptions: string[];
  mnemonic: { title: string; text: string; how: string };
  slogan: { title: string; text: string };
  ultraMini: { title: string; items: string[] };
  flow: { title: string; steps: string[] };
  cause: { title: string; rows: { cause: string; effect: string }[] };
  io: { title: string; input: string[]; process: string[]; output: string[] };
};

const CONCEPTS: Concept[] = [];

export default function MemoryTools({ passage }: { passage: PassageSummary | null }) {
  const [generated, setGenerated] = useState<Concept | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fill, setFill] = useState<Record<string, string>>({});
  const [reveal, setReveal] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const passageId = passage?.id ?? null;

  useEffect(() => {
    if (!passageId) { setGenerated(null); setError(null); setLoading(false); return; }
    let alive = true;
    setLoading(true);
    setError(null);
    api<Concept>(`/api/memory?passageId=${passageId}`)
      .then((r) => { if (alive) setGenerated(r); })
      .catch((e) => { if (alive) { setGenerated(null); setError((e as Error).message); } })
      .finally(() => { if (alive) setLoading(false); });
    return () => { alive = false; };
  }, [passageId]);

  useEffect(() => { setFill({}); setReveal(false); setFullscreen(false); }, [generated?.id]);

  const byParent = useMemo(() => {
    const m: Record<string, Node[]> = {};
    for (const n of (generated?.hierarchy ?? [])) {
      const k = n.parent ?? "__root__";
      (m[k] = m[k] || []).push(n);
    }
    return m;
  }, [generated]);

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFullscreen(false); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [fullscreen]);

  if (!passage) {
    return <Card title="Remember it"><Empty>Pick a passage from the sidebar to build memory tools from your own material.</Empty></Card>;
  }
  if (loading || !generated) {
    return <Card title="Remember it">{error ? <ErrorNote message={error} /> : <Busy label="Building memory tools from this passage…" />}</Card>;
  }
  const concept = generated;
  const blanks = concept.hierarchy.filter((n) => n.blank);
  const filled = blanks.filter((n) => fill[n.id] === n.label).length;

  function reset() { setFill({}); setReveal(false); }

  function Branch({ parentId }: { parentId: string | null }) {
    const kids = byParent[parentId ?? "__root__"] || [];
    if (!kids.length) return null;
    return (
      <ul className="tree-ul">
        {kids.map((n) => {
          const chosen = fill[n.id];
          const correct = chosen === n.label;
          const show = !n.blank || reveal;
          return (
            <li key={n.id} className="tree-li">
              <div className={`tree-node ${n.blank ? "tree-blank" : ""} ${parentId === null ? "tree-root" : ""}`}>
                {show ? (
                  <span className="font-medium">{n.label}{n.blank && <span className="ml-1"><Pill tone="good">was blank</Pill></span>}</span>
                ) : (
                  <span className="flex flex-wrap items-center justify-center gap-2">
                    <span className="text-[10px] font-bold uppercase tracking-wide text-amber-700">Fill</span>
                    <select className="max-w-[210px] rounded border border-line bg-white px-1 py-1 text-xs" value={chosen ?? ""} onChange={(e) => setFill((f) => ({ ...f, [n.id]: e.target.value }))}>
                      <option value="">Choose…</option>
                      {concept.blankOptions.map((o) => <option key={o} value={o}>{o}</option>)}
                    </select>
                    {chosen ? <Pill tone={correct ? "good" : "warn"}>{correct ? "Correct" : "Try again"}</Pill> : null}
                  </span>
                )}
              </div>
              <Branch parentId={n.id} />
            </li>
          );
        })}
      </ul>
    );
  }

  return (
    <>
      <Card title="Remember it">
        <p className="text-sm text-slate-600">Break the concept into a hierarchy, fill the missing steps, then use the memory aids to lock it in.</p>
        <p className="mt-3 text-sm"><span className="font-medium">From your working passage:</span> {passage.chapterTitle}{passage.title ? ` — ${passage.title}` : ""}</p>
        <p className="mt-1 text-xs text-slate-500">{concept.subject}</p>
      </Card>

      <Card title="Hierarchical flowchart — fill the blanks">
        <div className="mb-2 flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm text-slate-600">The concept as a tree of boxes (root → children). Fill the hidden boxes.</p>
          <div className="flex items-center gap-3">
            <span className="text-sm">{filled} / {blanks.length} correct</span>
            <button onClick={() => setFullscreen(true)} className="rounded-md border border-line bg-white px-2 py-1 text-xs font-medium text-ink hover:bg-desk" aria-label="Open in full screen" title="Open in full screen">⤢ Full screen</button>
          </div>
        </div>
        <div className="overflow-x-auto py-2">
          <div className="tree inline-block min-w-full px-2">
            <Branch parentId={null} />
          </div>
        </div>
        <div className="mt-3 flex gap-2">
          <Btn variant="ghost" onClick={reset}>Reset blanks</Btn>
          <Btn onClick={() => setReveal(true)}>Show answers</Btn>
        </div>
      </Card>

      <Card title={concept.mnemonic.title}>
        <p className="font-display text-xl">{concept.mnemonic.text}</p>
        <p className="mt-2 text-sm text-slate-600">{concept.mnemonic.how}</p>
      </Card>

      <Card title={concept.slogan.title}>
        <p className="font-display text-xl">{concept.slogan.text}</p>
      </Card>

      <Card title={concept.ultraMini.title}>
        <ul className="list-disc space-y-1 pl-5 text-sm">{concept.ultraMini.items.map((x) => <li key={x}>{x}</li>)}</ul>
      </Card>

      <Card title={concept.flow.title}>
        <div className="flex flex-wrap items-center gap-2">
          {concept.flow.steps.map((s, i) => (
            <span key={i} className="contents">
              <span className="rounded-md border border-accent/30 bg-accent-soft px-3 py-2 text-sm font-medium text-accent-deep">{s}</span>
              {i < concept.flow.steps.length - 1 && <span className="font-bold text-accent">→</span>}
            </span>
          ))}
        </div>
      </Card>

      {concept.cause.rows.length > 0 && (
        <Card title={concept.cause.title}>
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead><tr className="text-slate-500"><th className="py-2 pr-3">Idea</th><th className="py-2">Meaning</th></tr></thead>
              <tbody>{concept.cause.rows.map((r, i) => <tr key={i} className="border-t border-line align-top"><td className="py-2 pr-3 font-medium">{r.cause}</td><td className="py-2">{r.effect}</td></tr>)}</tbody>
            </table>
          </div>
        </Card>
      )}

      <Card title={concept.io.title}>
        <div className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-md border border-line bg-desk p-3">
            <p className="text-xs text-slate-500">Input</p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-sm">{concept.io.input.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
          <div className="rounded-md border border-accent/30 bg-accent-soft p-3">
            <p className="text-xs text-accent-deep">Process</p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-sm">{concept.io.process.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
          <div className="rounded-md border border-line bg-desk p-3">
            <p className="text-xs text-slate-500">Output</p>
            <ul className="mt-2 list-disc space-y-1 pl-4 text-sm">{concept.io.output.map((x) => <li key={x}>{x}</li>)}</ul>
          </div>
        </div>
      </Card>

      {fullscreen && (
        <div className="fixed inset-0 z-50 flex flex-col bg-desk" role="dialog" aria-modal="true" aria-label="Hierarchical flowchart full screen">
          <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line bg-white px-4 py-3">
            <div>
              <h2 className="font-display text-lg font-semibold">Hierarchical flowchart — fill the blanks</h2>
              <p className="text-xs text-slate-500">{concept.topic} · {filled} / {blanks.length} correct</p>
            </div>
            <div className="flex items-center gap-2">
              <Btn variant="ghost" onClick={reset}>Reset blanks</Btn>
              <Btn onClick={() => setReveal(true)}>Show answers</Btn>
              <button onClick={() => setFullscreen(false)} className="rounded-md border border-line bg-white px-3 py-2 text-sm font-medium text-ink hover:bg-desk" aria-label="Close full screen" title="Close full screen">✕ Close</button>
            </div>
          </div>
          <div className="flex-1 overflow-auto p-4">
            <div className="tree mx-auto inline-block min-w-full px-2">
              <Branch parentId={null} />
            </div>
          </div>
        </div>
      )}
    </>
  );
}
