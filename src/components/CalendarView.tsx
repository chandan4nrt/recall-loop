"use client";
import { useEffect, useMemo, useState } from "react";
import { Card, Pill } from "./ui";
import type { User } from "@/lib/client";

type Ev = { date: string; subject: string; topic: string; passage: string; activity: string; minutes?: number; score?: number; status: "done" | "planned"; source?: "teacher"; target?: string };

const SUBJECTS = [
  { name: "Biology 11", color: "#0f766e" },
  { name: "Chemistry 11", color: "#7c3aed" },
];
const color = (s: string) => SUBJECTS.find((x) => x.name === s)?.color ?? "#64748b";
const MONTH = ["January","February","March","April","May","June","July","August","September","October","November","December"];
const DOW = ["Mon","Tue","Wed","Thu","Fri","Sat","Sun"];
const iso = (y: number, m: number, d: number) => `${y}-${String(m + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
const isoOf = (d: Date) => iso(d.getFullYear(), d.getMonth(), d.getDate());
const addDays = (base: Date, n: number) => { const d = new Date(base); d.setDate(d.getDate() + n); return isoOf(d); };
const fmt = (d: string) => { const t = new Date(d + "T00:00:00"); return `${["Sun","Mon","Tue","Wed","Thu","Fri","Sat"][t.getDay()]} ${t.getDate()} ${MONTH[t.getMonth()].slice(0, 3)}`; };

/** Sample activity, dated relative to today so the demo never looks stale. */
function seedEvents(now: Date): Ev[] {
  return [
    { date: addDays(now, -13), subject: "Biology 11", topic: "Photosynthesis", passage: "The light reactions", activity: "Read", minutes: 30, status: "done" },
    { date: addDays(now, -12), subject: "Biology 11", topic: "Photosynthesis", passage: "The light reactions", activity: "Practice", minutes: 20, score: 0.72, status: "done" },
    { date: addDays(now, -9), subject: "Biology 11", topic: "Cellular respiration", passage: "Glycolysis", activity: "Read", minutes: 30, status: "done" },
    { date: addDays(now, -6), subject: "Chemistry 11", topic: "Chemical bonding", passage: "Ionic bonds", activity: "Quiz", minutes: 22, score: 0.74, status: "done" },
    { date: addDays(now, -4), subject: "Biology 11", topic: "Photosynthesis", passage: "The Calvin cycle", activity: "Practice", minutes: 25, score: 0.58, status: "done" },
    { date: addDays(now, -2), subject: "Chemistry 11", topic: "Thermodynamics", passage: "Enthalpy", activity: "Read", minutes: 20, status: "done" },
    { date: addDays(now, -1), subject: "Biology 11", topic: "Cellular respiration", passage: "Glycolysis", activity: "Revision", minutes: 15, score: 0.66, status: "done" },
    { date: addDays(now, 0), subject: "Biology 11", topic: "Photosynthesis", passage: "The light reactions", activity: "Read", minutes: 25, status: "planned" },
    { date: addDays(now, 3), subject: "Biology 11", topic: "Photosynthesis", passage: "The Calvin cycle", activity: "Read", minutes: 25, status: "planned" },
  ];
}

export function getLearningPathEvents(): Ev[] {
  if (typeof window === "undefined") return [];
  try { return JSON.parse(localStorage.getItem("recall_loop_learning_path") || "[]"); } catch { return []; }
}

export default function CalendarView({ user }: { user: User }) {
  const [now] = useState(() => new Date());
  const today = isoOf(now);
  const [month, setMonth] = useState(() => ({ y: now.getFullYear(), m: now.getMonth() }));
  const [day, setDay] = useState(today);
  const [lp, setLp] = useState<Ev[]>([]);
  useEffect(() => { setLp(getLearningPathEvents()); }, []);
  const events = useMemo(() => [...seedEvents(now), ...lp], [now, lp]);

  const startCol = (new Date(month.y, month.m, 1).getDay() + 6) % 7;
  const daysInMonth = new Date(month.y, month.m + 1, 0).getDate();
  const cells: (number | null)[] = [];
  for (let i = 0; i < startCol; i++) cells.push(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);

  const onDay = events.filter((e) => e.date === day);
  const monthKey = iso(month.y, month.m, 1).slice(0, 7);
  const counts: Record<string, number> = {};
  for (const e of events) if (e.date.slice(0, 7) === monthKey) counts[e.subject] = (counts[e.subject] || 0) + 1;

  return (
    <>
      <Card title={user.role === "teacher" ? "What you taught, day by day" : "What you learnt, day by day"}>
        <p className="mb-3 flex items-center gap-2 text-xs text-slate-500"><Pill tone="neutral">Sample data</Pill> Demo activity shown relative to today. Not yet wired to your real sessions.</p>
        <div className="mb-3 flex items-center justify-between gap-3">
          <button className="rounded border border-line px-2 py-1 text-sm" onClick={() => setMonth((s) => s.m === 0 ? { y: s.y - 1, m: 11 } : { y: s.y, m: s.m - 1 })}>‹</button>
          <h2 className="font-display text-xl">{MONTH[month.m]} {month.y}</h2>
          <div className="flex gap-2"><button className="rounded border border-line px-2 py-1 text-sm" onClick={() => setDay(today)}>Today</button><button className="rounded border border-line px-2 py-1 text-sm" onClick={() => setMonth((s) => s.m === 11 ? { y: s.y + 1, m: 0 } : { y: s.y, m: s.m + 1 })}>›</button></div>
        </div>
        <div className="mb-3 flex flex-wrap gap-4 text-xs text-slate-600">{SUBJECTS.map((s) => <span key={s.name} className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />{s.name}</span>)}</div>
        <div className="grid grid-cols-7 gap-1.5">
          {DOW.map((d) => <div key={d} className="py-1 text-center text-[10px] font-bold uppercase tracking-wide text-slate-500">{d}</div>)}
          {cells.map((d, i) => {
            if (!d) return <div key={`e${i}`} />;
            const key = iso(month.y, month.m, d);
            const evs = events.filter((e) => e.date === key);
            const sel = key === day;
            return (
              <button key={key} onClick={() => setDay(key)} className={`min-h-[62px] rounded-md border p-1.5 text-left ${sel ? "border-accent ring-2 ring-accent/20" : "border-line hover:border-accent/60"} bg-white`}>
                <span className={`inline-block text-xs font-semibold ${key === today ? "rounded-full bg-accent px-1.5 text-white" : ""}`}>{d}</span>
                <span className="mt-1 flex flex-wrap gap-0.5">{evs.slice(0, 4).map((e, j) => <span key={j} className="inline-block h-1.5 w-1.5 rounded-full" style={{ background: color(e.subject) }} />)}{evs.length > 4 && <span className="text-[10px] text-slate-500">+{evs.length - 4}</span>}</span>
              </button>
            );
          })}
        </div>
      </Card>

      <Card title={fmt(day)}>
        {onDay.length === 0 ? <p className="text-sm text-slate-600">Nothing {user.role === "teacher" ? "taught" : "learnt"} on this day.</p> : (
          <ul className="divide-y divide-line">{onDay.map((e, i) => (
            <li key={i} className="flex items-start justify-between gap-3 py-2 text-sm">
              <div>
                <p className="font-medium"><span className="mr-2 inline-block h-2.5 w-2.5 rounded-full align-middle" style={{ background: color(e.subject) }} />{e.topic} <span className="font-normal text-slate-600">— {e.passage}</span></p>
                <p className="text-slate-600">{e.subject} · {e.source === "teacher" ? "Teacher scheduled" : (e.status === "planned" ? "Planned" : (user.role === "teacher" ? "Taught" : "Learnt"))} · {e.activity}{e.target ? ` · for ${e.target}` : ""}{e.minutes ? ` · ${e.minutes} min` : ""}{e.score != null ? ` · score ${Math.round(e.score * 100)}%` : ""}</p>
              </div>
              <div className="flex gap-1">{e.source === "teacher" && <Pill tone="good">Learning path</Pill>}<Pill tone={e.status === "planned" ? "warn" : "good"}>{e.status === "planned" ? "Planned" : "Done"}</Pill></div>
            </li>
          ))}</ul>
        )}
      </Card>

      <Card title="This month by subject">
        <div className="grid gap-3 sm:grid-cols-2">{SUBJECTS.map((s) => (
          <div key={s.name} className="rounded-md border border-line bg-white p-3 text-sm"><div className="flex items-center justify-between"><span className="inline-flex items-center gap-2 font-medium"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: s.color }} />{s.name}</span><span className="text-slate-500">{counts[s.name] || 0} sessions</span></div></div>
        ))}</div>
      </Card>
    </>
  );
}
