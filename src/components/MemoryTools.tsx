"use client";
import { useEffect, useMemo, useState } from "react";
import { api, type PassageSummary } from "@/lib/client";
import { Busy, Btn, Card, ErrorNote, Pill } from "./ui";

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

const CONCEPTS: Concept[] = [
  {
    id: "light",
    subject: "Biology 11",
    topic: "Photosynthesis — The light reactions",
    paragraph: "Inside the chloroplast, thylakoid membranes absorb light. Chlorophyll captures energy, water is split (photolysis) to release electrons, protons and oxygen. Electrons move down an electron transport chain that pumps protons, building a gradient. Protons flow through ATP synthase to make ATP, and NADP+ accepts electrons to form NADPH. ATP and NADPH power the Calvin cycle.",
    hierarchy: [
      { id: "r", label: "Light reactions (thylakoid membrane)", parent: null },
      { id: "r1", label: "Light capture", parent: "r" },
      { id: "r1a", label: "Chlorophyll absorbs light energy", parent: "r1" },
      { id: "r2", label: "Photolysis (water is split)", parent: "r", blank: true },
      { id: "r2a", label: "Releases electrons, H+ and O2", parent: "r2" },
      { id: "r3", label: "Electron transport chain", parent: "r" },
      { id: "r3a", label: "Pumps protons to build a gradient", parent: "r3", blank: true },
      { id: "r4", label: "ATP synthase makes ATP", parent: "r" },
      { id: "r4a", label: "Protons flow back through ATP synthase", parent: "r4", blank: true },
      { id: "r5", label: "NADPH is formed", parent: "r" },
      { id: "r5a", label: "NADP+ accepts electrons and H+", parent: "r5" },
      { id: "r6", label: "ATP + NADPH go to Calvin cycle", parent: "r" },
    ],
    blankOptions: ["Photolysis (water is split)", "Pumps protons to build a gradient", "Protons flow back through ATP synthase", "Carbon dioxide is fixed into glucose", "Oxygen is turned into water"],
    mnemonic: { title: "Mnemonic", text: "“Light Water Electrons Pump ATP NADPH” → L-W-E-P-A-N.", how: "First letter of each key step in order." },
    slogan: { title: "Slogan", text: "“Split water, pump protons, power sugar.”" },
    ultraMini: { title: "Ultra-mini notes", items: ["Where: thylakoid membrane.", "In: light + water + ADP + NADP+.", "Out: O2 + ATP + NADPH.", "Key move: proton gradient → ATP.", "Purpose: fuel the Calvin cycle."] },
    flow: { title: "Flowchart (process)", steps: ["Light hits chlorophyll", "Water splits (photolysis)", "Electrons travel down ETC", "Protons pumped → gradient", "Protons flow through ATP synthase → ATP", "NADP+ → NADPH", "ATP + NADPH to Calvin cycle"] },
    cause: { title: "Cause → effect", rows: [
      { cause: "Chlorophyll absorbs light", effect: "Electrons gain energy and leave chlorophyll." },
      { cause: "Water is split", effect: "Electrons replace lost ones; O2 is released." },
      { cause: "ETC pumps protons", effect: "A proton gradient builds in the thylakoid space." },
      { cause: "Protons flow through ATP synthase", effect: "ATP is made from ADP + phosphate." },
    ] },
    io: { title: "Input → process → output", input: ["Light energy", "Water (H2O)", "ADP + phosphate", "NADP+"], process: ["Chlorophyll captures light", "Photolysis splits water", "ETC pumps protons", "ATP synthase makes ATP", "NADP+ reduced to NADPH"], output: ["Oxygen (O2)", "ATP", "NADPH"] },
  },
  {
    id: "gly",
    subject: "Biology 11",
    topic: "Cellular respiration — Glycolysis",
    paragraph: "Glycolysis happens in the cytoplasm and does not need oxygen. One glucose (6 carbons) is split into two pyruvate molecules (3 carbons each). The process uses 2 ATP but makes 4 ATP (net gain 2) and produces 2 NADH.",
    hierarchy: [
      { id: "g", label: "Glycolysis (cytoplasm)", parent: null },
      { id: "g1", label: "Glucose (6C) enters", parent: "g" },
      { id: "g2", label: "2 ATP used to activate glucose", parent: "g", blank: true },
      { id: "g3", label: "Split into two 3-carbon molecules", parent: "g" },
      { id: "g4", label: "4 ATP produced (net gain 2)", parent: "g", blank: true },
      { id: "g5", label: "2 NADH produced", parent: "g" },
      { id: "g6", label: "2 Pyruvate (3C) formed", parent: "g", blank: true },
      { id: "g7", label: "No oxygen required", parent: "g" },
    ],
    blankOptions: ["2 ATP used to activate glucose", "4 ATP produced (net gain 2)", "2 Pyruvate (3C) formed", "Oxygen accepts electrons", "Happens inside mitochondria"],
    mnemonic: { title: "Mnemonic", text: "“Good Guys Pay Nicely” → Glucose, Glucose-activation, Pyruvate, Net ATP.", how: "Remember the order: start, spend, split, gain." },
    slogan: { title: "Slogan", text: "“Split sugar, spend a little, earn a little — no oxygen needed.”" },
    ultraMini: { title: "Ultra-mini notes", items: ["Where: cytoplasm.", "In: glucose + 2 ATP + NAD+.", "Out: 2 pyruvate + 2 net ATP + 2 NADH.", "O2: not needed.", "Next: pyruvate goes to mitochondria (if O2 present)."] },
    flow: { title: "Flowchart (process)", steps: ["Glucose enters cytoplasm", "2 ATP invested", "Glucose split into two 3C molecules", "4 ATP made, 2 NADH made", "2 Pyruvate formed"] },
    cause: { title: "Cause → effect", rows: [
      { cause: "2 ATP are invested", effect: "Glucose becomes unstable and can be split." },
      { cause: "Glucose splits", effect: "Two 3-carbon molecules are formed." },
      { cause: "NAD+ accepts electrons", effect: "NADH is produced to carry energy." },
    ] },
    io: { title: "Input → process → output", input: ["Glucose", "2 ATP", "2 NAD+"], process: ["Invest ATP", "Split 6C into two 3C", "Harvest ATP and electrons"], output: ["2 Pyruvate", "4 ATP (net 2)", "2 NADH"] },
  },
];

export default function MemoryTools({ passage }: { passage: PassageSummary | null }) {
  const [sampleId, setSampleId] = useState(CONCEPTS[0].id);
  const [generated, setGenerated] = useState<Concept | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [fill, setFill] = useState<Record<string, string>>({});
  const [reveal, setReveal] = useState(false);
  const [fullscreen, setFullscreen] = useState(false);

  const sample = CONCEPTS.find((c) => c.id === sampleId) ?? CONCEPTS[0];
  const concept = passage && generated ? generated : sample;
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

  useEffect(() => { setFill({}); setReveal(false); setFullscreen(false); }, [concept.id]);

  const byParent = useMemo(() => {
    const m: Record<string, Node[]> = {};
    for (const n of concept.hierarchy) {
      const k = n.parent ?? "__root__";
      (m[k] = m[k] || []).push(n);
    }
    return m;
  }, [concept]);

  const blanks = concept.hierarchy.filter((n) => n.blank);
  const filled = blanks.filter((n) => fill[n.id] === n.label).length;

  function reset() { setFill({}); setReveal(false); }

  useEffect(() => {
    if (!fullscreen) return;
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") setFullscreen(false); };
    window.addEventListener("keydown", onKey);
    document.body.style.overflow = "hidden";
    return () => { window.removeEventListener("keydown", onKey); document.body.style.overflow = ""; };
  }, [fullscreen]);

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

  const usingPassage = Boolean(passage);

  return (
    <>
      <Card title="Remember it">
        <p className="text-sm text-slate-600">Break the concept into a hierarchy, fill the missing steps, then use the memory aids to lock it in.</p>
        {usingPassage ? (
          <p className="mt-3 text-sm">
            <span className="font-medium">From your working passage:</span> {passage!.chapterTitle}{passage!.title ? ` — ${passage!.title}` : ""}
          </p>
        ) : (
          <label className="mt-3 block">
            <span className="mb-1 block text-sm font-medium">Concept</span>
            <select className="rounded-md border border-line bg-white px-2 py-2 text-sm" value={sampleId} onChange={(e) => setSampleId(e.target.value)}>
              {CONCEPTS.map((c) => <option key={c.id} value={c.id}>{c.topic}</option>)}
            </select>
            <span className="mt-1 block text-xs text-slate-500">Pick a passage in the sidebar to build these tools from your own material.</span>
          </label>
        )}
        <p className="mt-1 text-xs text-slate-500">{concept.subject}{!usingPassage && <span> · Sample concept</span>}</p>
        {usingPassage && loading && <Busy label="Building memory tools from your passage…" />}
        {usingPassage && error && !generated && <div className="mt-2"><ErrorNote message={`Could not build tools from this passage (${error}). Showing a sample concept instead.`} /></div>}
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
