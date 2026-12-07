"use client";
import { useMemo, useState } from "react";
import { Card, Pill } from "./ui";

type Row = { date: string; subject: string; topic: string; passage: string; activity: string; minutes: number; score: number | null };

const isoOf = (d: Date) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
const addDays = (base: Date, n: number) => { const d = new Date(base); d.setDate(d.getDate() + n); return isoOf(d); };

const SUBJECTS = ["Biology 11", "Chemistry 11"];
const color = (s: string) => (s === "Biology 11" ? "#0f766e" : "#7c3aed");
const fmt = (iso: string) => { const d = new Date(iso + "T00:00:00"); return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }); };

/** Sample study log, dated relative to today so the demo never looks stale. */
function seedRows(now: Date): Row[] {
  return [
    { date: addDays(now, 0), subject: "Biology 11", topic: "Photosynthesis", passage: "The light reactions", activity: "Read", minutes: 25, score: null },
    { date: addDays(now, -1), subject: "Biology 11", topic: "Cellular respiration", passage: "Glycolysis", activity: "Revision", minutes: 15, score: 0.66 },
    { date: addDays(now, -2), subject: "Chemistry 11", topic: "Thermodynamics", passage: "Enthalpy", activity: "Practice", minutes: 20, score: 0.71 },
    { date: addDays(now, -4), subject: "Biology 11", topic: "Photosynthesis", passage: "The Calvin cycle", activity: "Practice", minutes: 25, score: 0.58 },
    { date: addDays(now, -5), subject: "Biology 11", topic: "Cell structure", passage: "Mitochondria", activity: "Read", minutes: 18, score: null },
    { date: addDays(now, -6), subject: "Chemistry 11", topic: "Chemical bonding", passage: "Ionic bonds", activity: "Quiz", minutes: 22, score: 0.74 },
    { date: addDays(now, -9), subject: "Biology 11", topic: "Cellular respiration", passage: "Glycolysis", activity: "Read", minutes: 30, score: null },
    { date: addDays(now, -11), subject: "Chemistry 11", topic: "Atomic structure", passage: "Orbitals", activity: "Read", minutes: 25, score: null },
    { date: addDays(now, -12), subject: "Biology 11", topic: "Photosynthesis", passage: "The light reactions", activity: "Practice", minutes: 20, score: 0.72 },
    { date: addDays(now, -13), subject: "Biology 11", topic: "Photosynthesis", passage: "The light reactions", activity: "Read", minutes: 30, score: null },
    { date: addDays(now, -17), subject: "Chemistry 11", topic: "Atomic structure", passage: "Electron configuration", activity: "Quiz", minutes: 18, score: 0.81 },
    { date: addDays(now, -20), subject: "Biology 11", topic: "Cell structure", passage: "Cell membrane", activity: "Read", minutes: 22, score: null },
    { date: addDays(now, -25), subject: "Chemistry 11", topic: "Chemical bonding", passage: "Covalent bonds", activity: "Practice", minutes: 24, score: 0.63 },
    { date: addDays(now, -29), subject: "Biology 11", topic: "Genetics", passage: "Mendel’s laws", activity: "Read", minutes: 20, score: null },
  ];
}

export default function HistoryView() {
  const [range, setRange] = useState<"weekly" | "biweekly" | "monthly" | "all">("biweekly");
  const [subject, setSubject] = useState("all");
  const [now] = useState(() => new Date());
  const today = isoOf(now);
  const all = useMemo(() => seedRows(now), [now]);

  const rows = useMemo(() => {
    const days = range === "weekly" ? 7 : range === "biweekly" ? 14 : range === "monthly" ? 30 : 3650;
    const t = new Date(now);
    t.setDate(t.getDate() - days + 1);
    const start = isoOf(t);
    return all.filter((r) => r.date >= start && r.date <= today && (subject === "all" || r.subject === subject))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [range, subject, now, today, all]);

  const bySubject = SUBJECTS.map((s) => {
    const items = rows.filter((r) => r.subject === s);
    return { subject: s, n: items.length, minutes: items.reduce((a, r) => a + r.minutes, 0) };
  }).filter((x) => x.n > 0);
  const totalMin = bySubject.reduce((a, x) => a + x.minutes, 0);

  return (
    <>
      <Card title="History">
        <p className="mb-3 flex items-center gap-2 text-xs text-slate-500"><Pill tone="neutral">Sample data</Pill> Demo study log shown relative to today. Not yet wired to your real sessions.</p>
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap gap-2">
              {([["weekly", "Weekly"], ["biweekly", "Bi-weekly"], ["monthly", "Monthly"], ["all", "All"]] as const).map(([v, l]) => (
                <button key={v} onClick={() => setRange(v)} className={`rounded-md border px-3 py-1.5 text-sm font-medium ${range === v ? "border-accent bg-accent-soft text-accent-deep" : "border-line bg-white text-ink"}`}>{l}</button>
              ))}
            </div>
            <p className="mt-2 text-sm text-slate-600">Showing {rows.length} session{rows.length === 1 ? "" : "s"}{range !== "all" ? ` in the last ${range === "weekly" ? "7" : range === "biweekly" ? "14" : "30"} days` : ""}.</p>
          </div>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Subject</span>
            <select className="rounded-md border border-line bg-white px-2 py-2 text-sm" value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="all">All subjects</option>
              {SUBJECTS.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        </div>
      </Card>

      <Card title="Learnt by subject">
        {bySubject.length === 0 ? <p className="text-sm text-slate-600">No sessions in this range.</p> : (
          <div className="grid gap-3 sm:grid-cols-2">{bySubject.map((b) => (
            <div key={b.subject} className="rounded-md border border-line p-3">
              <div className="flex items-center justify-between text-sm"><span className="inline-flex items-center gap-2 font-medium"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color(b.subject) }} />{b.subject}</span><span className="text-slate-500">{b.n} sessions · {b.minutes} min</span></div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-desk"><div className="h-full rounded-full bg-accent" style={{ width: `${totalMin ? (b.minutes / totalMin) * 100 : 0}%` }} /></div>
            </div>
          ))}</div>
        )}
      </Card>

      <Card title="Past topics">
        {rows.length === 0 ? <p className="text-sm text-slate-600">Nothing logged in this range.</p> : (
          <div className="space-y-4">{SUBJECTS.filter((s) => rows.some((r) => r.subject === s)).map((s) => (
            <div key={s}>
              <h3 className="mb-1 flex items-center gap-2 font-semibold"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color(s) }} />{s}</h3>
              <ul className="divide-y divide-line">{rows.filter((r) => r.subject === s).map((r, i) => (
                <li key={i} className="flex items-start justify-between gap-3 py-2 text-sm">
                  <div><p className="font-medium">{r.topic} <span className="font-normal text-slate-600">— {r.passage}</span></p><p className="text-slate-600">{fmt(r.date)} · {r.activity} · {r.minutes} min{r.score != null ? ` · score ${Math.round(r.score * 100)}%` : ""}</p></div>
                  <div className="flex gap-1"><Pill>{r.activity}</Pill>{r.score != null && <Pill tone={r.score >= 0.6 ? "good" : "warn"}>{Math.round(r.score * 100)}%</Pill>}</div>
                </li>
              ))}</ul>
            </div>
          ))}</div>
        )}
      </Card>
    </>
  );
}
