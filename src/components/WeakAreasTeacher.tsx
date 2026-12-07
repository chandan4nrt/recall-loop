"use client";
import { useEffect, useState } from "react";
import { Btn, Card, Pill, inputCls } from "./ui";

type Weak = { topic: string; subject: string; chapter: string; avg: number; note: string };
type Student = { id: string; name: string; weak: Weak[] };
type PlanItem = { id: string; target: string; topic: string; subject: string; date: string; time: string; status: string };

const COLLECTIVE = [
  { topic: "Proton gradient & ATP synthase", subject: "Biology 11", chapter: "Photosynthesis", students: 9, total: 18, avg: 0.41, evidence: "Missed in quiz + practice cycle 2", priority: "High" },
  { topic: "Why glycolysis is anaerobic", subject: "Biology 11", chapter: "Cellular respiration", students: 7, total: 18, avg: 0.48, evidence: "Common doubt + low practice score", priority: "High" },
  { topic: "RuBP regeneration (Calvin cycle)", subject: "Biology 11", chapter: "Photosynthesis", students: 6, total: 18, avg: 0.55, evidence: "Missed idea in answers", priority: "Medium" },
];

const STUDENTS: Student[] = [
  { id: "asha", name: "Asha Rao", weak: [
    { topic: "Proton gradient", subject: "Biology 11", chapter: "Photosynthesis", avg: 0.52, note: "Missed 'proton gradient' in 2 answers; 1 blind spot." },
    { topic: "ADP/NADP+ recycling", subject: "Biology 11", chapter: "Photosynthesis", avg: 0.55, note: "Left out return of carriers in quiz." },
  ] },
  { id: "ravi", name: "Ravi Menon", weak: [
    { topic: "Why glycolysis is anaerobic", subject: "Biology 11", chapter: "Cellular respiration", avg: 0.38, note: "Asked doubt; practice score 38%." },
    { topic: "Proton gradient & ATP synthase", subject: "Biology 11", chapter: "Photosynthesis", avg: 0.34, note: "Hint level high; 2 blind spots." },
  ] },
  { id: "meera", name: "Meera Shah", weak: [
    { topic: "RuBP regeneration", subject: "Biology 11", chapter: "Photosynthesis", avg: 0.61, note: "Minor gap; otherwise strong." },
  ] },
];

const GENERATED: Record<string, { title: string; forWho: string; blocks: { heading: string; text: string }[] }> = {
  collective: { title: "Proton gradient & ATP synthase (Photosynthesis)", forWho: "Biology 11A (collective)", blocks: [
    { heading: "The big idea", text: "The light reactions store energy in two ways: ATP and NADPH. ATP is made by using a proton (H+) gradient like water behind a dam." },
    { heading: "Step by step", text: "1) Light excites chlorophyll and electrons move down the electron transport chain. 2) The chain pumps protons into the thylakoid space, building a gradient. 3) Protons flow back through ATP synthase. 4) That flow spins ATP synthase to join ADP + phosphate into ATP." },
    { heading: "Common mistake to fix", text: "The gradient is not 'extra ATP' — it is stored potential energy. ATP is made only when protons flow through ATP synthase." },
    { heading: "Quick self-check", text: "What would happen if the thylakoid membrane stopped pumping protons? (Answer: no gradient, so ATP synthase cannot make ATP.)" },
  ] },
  asha: { title: "ADP/NADP+ recycling in photosynthesis", forWho: "Asha Rao (individual)", blocks: [
    { heading: "The big idea", text: "The two stages of photosynthesis depend on each other by swapping energy carriers." },
    { heading: "Step by step", text: "Light reactions produce ATP and NADPH. The Calvin cycle uses them to fix CO2 into sugar, and returns ADP + phosphate and NADP+ back to the light reactions to be recharged." },
    { heading: "Common mistake to fix", text: "The Calvin cycle does not only 'use' ATP/NADPH — it also returns the empty carriers so the light reactions can continue." },
    { heading: "Quick self-check", text: "Name the two molecules the Calvin cycle sends back to the light reactions. (ADP and NADP+.)" },
  ] },
  ravi: { title: "Why glycolysis is anaerobic", forWho: "Ravi Menon (individual)", blocks: [
    { heading: "The big idea", text: "Glycolysis breaks glucose in the cytoplasm and does not need oxygen." },
    { heading: "Step by step", text: "Glucose is split into two pyruvate molecules, making a small net gain of ATP and NADH. The electron acceptor here is NAD+, not oxygen. Oxygen is only needed later in the mitochondrial electron transport chain." },
    { heading: "Common mistake to fix", text: "'No oxygen needed' does not mean oxygen is never involved in respiration — it means this first stage runs without it." },
    { heading: "Quick self-check", text: "Where does glycolysis happen, and does it use oxygen? (Cytoplasm; no.)" },
  ] },
  meera: { title: "RuBP regeneration in the Calvin cycle", forWho: "Meera Shah (individual)", blocks: [
    { heading: "The big idea", text: "The Calvin cycle must rebuild its starting molecule (RuBP) so the cycle can keep fixing carbon." },
    { heading: "Step by step", text: "Rubisco attaches CO2 to RuBP (5 carbons). The products are reduced to 3-carbon sugars. Most of that sugar is used to regenerate RuBP, and only some leaves to build glucose." },
    { heading: "Common mistake to fix", text: "Not every turn makes a whole glucose; RuBP must be regenerated each time." },
    { heading: "Quick self-check", text: "Why does the cycle need several turns to make one glucose? (Most carbon is recycled to remake RuBP.)" },
  ] },
};

const LP_KEY = "recall_loop_learning_path";
const SCHED_KEY = "recall_loop_lp_schedule";
const pct = (x: number) => `${Math.round(x * 100)}%`;
const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (base: Date, n: number) => { const d = new Date(base); d.setDate(d.getDate() + n); return isoOf(d); };

function loadSched(): PlanItem[] {
  if (typeof window === "undefined") return [];
  try { const v = JSON.parse(localStorage.getItem(SCHED_KEY) || "[]"); return Array.isArray(v) ? v : []; } catch { return []; }
}

export default function WeakAreasTeacher() {
  const [now] = useState(() => new Date());
  const [studentId, setStudentId] = useState("asha");
  const [genKey, setGenKey] = useState("collective");
  const [msg, setMsg] = useState("");
  const [schedule, setSchedule] = useState<PlanItem[]>(() => [
    { id: "lp1", target: "Biology 11A (collective)", topic: "Proton gradient & ATP synthase", subject: "Biology 11", date: addDays(now, 1), time: "10:00", status: "Scheduled" },
    { id: "lp2", target: "Ravi Menon", topic: "Why glycolysis is anaerobic", subject: "Biology 11", date: addDays(now, 2), time: "16:00", status: "Scheduled" },
  ]);
  const [date, setDate] = useState(() => addDays(now, 4));
  const [time, setTime] = useState("16:00");
  const [target, setTarget] = useState("Biology 11A (whole class)");

  useEffect(() => { const s = loadSched(); if (s.length) setSchedule(s); }, []);
  const student = STUDENTS.find((s) => s.id === studentId) ?? STUDENTS[0];
  const gen = GENERATED[genKey] ?? GENERATED.collective;

  function scheduleIt() {
    const item: PlanItem = { id: "lp" + Date.now(), target: genKey === "collective" ? "Biology 11A (collective)" : (STUDENTS.find((s) => s.id === genKey)?.name ?? target), topic: gen.title, subject: "Biology 11", date, time, status: "Scheduled" };
    const next = [item, ...schedule];
    setSchedule(next);
    try { localStorage.setItem(SCHED_KEY, JSON.stringify(next)); } catch {}
    // also push a calendar-visible event
    try {
      const raw = JSON.parse(localStorage.getItem(LP_KEY) || "[]");
      const ev = { date: item.date, subject: item.subject, topic: item.topic, passage: item.target.includes("collective") ? "Class learning path" : "Personal learning path", activity: "Learning path", minutes: 20, status: "planned", source: "teacher", target: item.target };
      localStorage.setItem(LP_KEY, JSON.stringify([ev, ...(Array.isArray(raw) ? raw : [])]));
    } catch {}
    setMsg(`Added to learning path and visible on the student calendar (${date}).`);
  }

  return (
    <>
      <Card title="Class weak areas (collective)">
        <p className="mb-1 flex items-center gap-2 text-xs text-slate-500"><Pill tone="neutral">Sample data</Pill> Demo weak-area signals. Not yet wired to your class’s real results.</p>
        <p className="mb-3 text-sm text-slate-600">Based on quiz answers, practice scores, hints, and doubts across the class. Use this to plan a group fix.</p>
        <div className="overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead><tr className="text-slate-500"><th className="py-2 pr-3">Topic</th><th className="py-2 pr-3">Subject / chapter</th><th className="py-2 pr-3">Students struggling</th><th className="py-2 pr-3">Class avg</th><th className="py-2 pr-3">Evidence</th><th className="py-2">Priority</th></tr></thead>
            <tbody>{COLLECTIVE.map((r) => (
              <tr key={r.topic} className="border-t border-line align-top">
                <td className="py-2 pr-3 font-medium">{r.topic}</td>
                <td className="py-2 pr-3 text-slate-600">{r.subject} · {r.chapter}</td>
                <td className="py-2 pr-3">{r.students} / {r.total}</td>
                <td className="py-2 pr-3"><Pill tone={r.avg < 0.5 ? "bad" : "warn"}>{pct(r.avg)}</Pill></td>
                <td className="py-2 pr-3">{r.evidence}</td>
                <td className="py-2"><Pill tone={r.priority === "High" ? "bad" : "warn"}>{r.priority}</Pill></td>
              </tr>
            ))}</tbody>
          </table>
        </div>
      </Card>

      <Card title="Individual weak areas">
        <label className="block"><span className="mb-1 block text-sm font-medium">Student</span>
          <select className={`${inputCls} max-w-xs`} value={studentId} onChange={(e) => setStudentId(e.target.value)}>{STUDENTS.map((s) => <option key={s.id} value={s.id}>{s.name}</option>)}</select>
        </label>
        <p className="mt-2 text-sm text-slate-600">Personal weak topics for <span className="font-medium text-ink">{student.name}</span>.</p>
        <ul className="mt-2 divide-y divide-line">{student.weak.map((x) => (
          <li key={x.topic} className="flex items-start justify-between gap-3 py-2 text-sm">
            <div><p className="font-medium">{x.topic} <span className="font-normal text-slate-600">· {x.chapter}</span></p><p className="text-slate-600">{x.subject} · {x.note}</p></div>
            <Pill tone={x.avg < 0.5 ? "bad" : "warn"}>{pct(x.avg)}</Pill>
          </li>
        ))}</ul>
      </Card>

      <Card title="Create comprehensive content (AI)">
        <p className="mb-3 text-sm text-slate-600">Pick a weak area and generate a clear, comprehensive lesson for the student(s).</p>
        <div className="flex flex-wrap items-end gap-3">
          <label className="block min-w-[280px]"><span className="mb-1 block text-sm font-medium">Weak area to cover</span>
            <select className={inputCls} value={genKey} onChange={(e) => { setGenKey(e.target.value); setMsg(""); }}>
              <option value="collective">Class (collective): Proton gradient & ATP synthase</option>
              {STUDENTS.map((s) => <option key={s.id} value={s.id}>{s.name} (individual): {s.weak[0].topic}</option>)}
            </select>
          </label>
          <Btn onClick={() => setMsg("Content generated for the selected weak area (mock). Review it below, then schedule it.")}>Generate content</Btn>
        </div>
        {msg && <p className="mt-2 text-sm text-accent-deep">{msg}</p>}
        <div className="mt-3 rounded-md border border-line bg-white p-4">
          <p className="flex items-center gap-2 font-medium"><Pill tone="good">Generated</Pill> {gen.title}</p>
          <p className="mt-1 text-sm text-slate-600">For: {gen.forWho}</p>
          {gen.blocks.map((b) => <div key={b.heading} className="mt-3"><p className="font-medium">{b.heading}</p><p className="mt-1 text-sm text-slate-700">{b.text}</p></div>)}
        </div>
        <p className="mt-2 text-xs text-slate-500">Demo: content is pre-written mock output (no real model call).</p>
      </Card>

      <Card title="Schedule in learning path">
        <p className="mb-3 text-sm text-slate-600">Add the generated content to the calendar. Scheduled items appear on the student’s calendar.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="mb-1 block text-sm font-medium">Assign to</span><select className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)}><option>Biology 11A (whole class)</option>{STUDENTS.map((s) => <option key={s.id}>{s.name}</option>)}</select></label>
          <label className="block"><span className="mb-1 block text-sm font-medium">Topic</span><input className={inputCls} value={gen.title} readOnly /></label>
          <label className="block"><span className="mb-1 block text-sm font-medium">Date</span><input type="date" className={inputCls} value={date} onChange={(e) => setDate(e.target.value)} /></label>
          <label className="block"><span className="mb-1 block text-sm font-medium">Time</span><input type="time" className={inputCls} value={time} onChange={(e) => setTime(e.target.value)} /></label>
        </div>
        <div className="mt-3"><Btn onClick={scheduleIt}>Add to calendar</Btn></div>
      </Card>

      <Card title="Learning path (scheduled)">
        <ul className="divide-y divide-line">{schedule.map((s) => (
          <li key={s.id} className="flex items-start justify-between gap-3 py-2 text-sm">
            <div><p className="font-medium">{s.topic}</p><p className="text-slate-600">{s.subject} · For: {s.target} · {s.date} at {s.time}</p></div>
            <div className="flex gap-1"><Pill tone="good">{s.status}</Pill><Pill tone="good">Visible to student</Pill></div>
          </li>
        ))}</ul>
      </Card>
    </>
  );
}
