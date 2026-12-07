"use client";
import { useEffect, useState } from "react";
import { Btn, Card, Pill, inputCls } from "./ui";

type Reminder = { id: string; subject: string; topic: string; passage: string; when: string; time: string; repeat: string; alarm: boolean; done: boolean; note: string };

const KEY = "recall_loop_reminders";
const DEFAULTS: Reminder[] = [
  { id: "r1", subject: "Biology 11", topic: "Photosynthesis", passage: "The light reactions", when: "Today", time: "19:00", repeat: "Once", alarm: true, done: false, note: "Finish the light reactions and write two questions." },
  { id: "r2", subject: "Chemistry 11", topic: "Chemical bonding", passage: "Covalent bonds", when: "Tomorrow", time: "08:00", repeat: "Once", alarm: false, done: false, note: "" },
  { id: "r3", subject: "Biology 11", topic: "Cellular respiration", passage: "Glycolysis", when: "In 2 days", time: "18:30", repeat: "Weekly", alarm: true, done: false, note: "Revisit why glycolysis is anaerobic." },
];

const SUBJECTS = ["Biology 11", "Chemistry 11"];
const TOPICS = ["Photosynthesis", "Cellular respiration", "Cell structure", "Genetics", "Atomic structure", "Chemical bonding", "Thermodynamics"];

function load(): Reminder[] {
  if (typeof window === "undefined") return DEFAULTS;
  try { const v = JSON.parse(localStorage.getItem(KEY) || ""); return Array.isArray(v) ? v : DEFAULTS; } catch { return DEFAULTS; }
}
function save(items: Reminder[]) { try { localStorage.setItem(KEY, JSON.stringify(items)); } catch {} }

export default function StudyPlan() {
  const [items, setItems] = useState<Reminder[]>(DEFAULTS);
  const [subject, setSubject] = useState(SUBJECTS[0]);
  const [topic, setTopic] = useState(TOPICS[0]);
  const [when, setWhen] = useState("Today");
  const [time, setTime] = useState("19:00");
  const [repeat, setRepeat] = useState("Once");
  const [alarm, setAlarm] = useState(true);
  const [note, setNote] = useState("");

  useEffect(() => { setItems(load()); }, []);
  function upd(next: Reminder[] | ((c: Reminder[]) => Reminder[])) { setItems((cur) => { const n = typeof next === "function" ? next(cur) : next; save(n); return n; }); }

  const pending = items.filter((r) => !r.done);
  const next = pending.find((r) => r.alarm) || pending[0];

  function add() {
    upd((cur) => [{ id: "r" + Date.now(), subject, topic, passage: topic, when, time, repeat, alarm, done: false, note }, ...cur]);
    setNote("");
  }

  return (
    <>
      <Card title="Next reminder">
        {next ? (
          <>
            <p className="font-medium">{next.topic} <span className="font-normal text-slate-600">— {next.passage}</span></p>
            <p className="text-sm text-slate-600">{next.subject} · {next.when} at {next.time} · {next.repeat}</p>
            <p className="mt-2 text-sm">{next.alarm ? <Pill tone="good">Alarm on</Pill> : <Pill tone="warn">Alarm off</Pill>} <span className="text-slate-600">{next.note || "Reminder to read this topic."}</span></p>
          </>
        ) : <p className="text-sm text-slate-600">All caught up. Add a reminder below.</p>}
      </Card>

      <Card title="Your study plan">
        <p className="mb-1 flex items-center gap-2 text-xs text-slate-500"><Pill tone="neutral">Sample data</Pill> Demo reminders saved in this browser. Not yet synced to your account.</p>
        <p className="mb-3 text-sm text-slate-600">Reminders to read a topic. Toggle Alarm to mark which ones should ring.</p>
        <ul className="divide-y divide-line">
          {items.map((r) => (
            <li key={r.id} className={`flex items-start justify-between gap-3 py-3 text-sm ${r.done ? "opacity-60" : ""}`}>
              <div>
                <p className="font-medium">{r.topic} <span className="font-normal text-slate-600">— {r.passage}</span></p>
                <p className="text-slate-600">{r.subject} · {r.when} at {r.time} · {r.repeat}{r.note ? ` · ${r.note}` : ""}</p>
              </div>
              <div className="flex items-center gap-3">
                <label className="flex items-center gap-2 text-xs"><input type="checkbox" checked={r.alarm} onChange={() => upd((c) => c.map((x) => x.id === r.id ? { ...x, alarm: !x.alarm } : x))} /> Alarm</label>
                <Btn variant="ghost" onClick={() => upd((c) => c.map((x) => x.id === r.id ? { ...x, done: !x.done } : x))}>{r.done ? "Undo" : "Mark done"}</Btn>
              </div>
            </li>
          ))}
        </ul>
      </Card>

      <Card title="Set a reminder">
        <p className="mb-3 text-sm text-slate-600">Pick the subject and topic, then choose when to be reminded to read it.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block"><span className="mb-1 block text-sm font-medium">Subject</span><select className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)}>{SUBJECTS.map((s) => <option key={s}>{s}</option>)}</select></label>
          <label className="block"><span className="mb-1 block text-sm font-medium">Topic</span><select className={inputCls} value={topic} onChange={(e) => setTopic(e.target.value)}>{TOPICS.map((t) => <option key={t}>{t}</option>)}</select></label>
          <label className="block"><span className="mb-1 block text-sm font-medium">Day</span><select className={inputCls} value={when} onChange={(e) => setWhen(e.target.value)}><option>Today</option><option>Tomorrow</option><option>Pick a date…</option></select></label>
          <label className="block"><span className="mb-1 block text-sm font-medium">Time</span><input type="time" className={inputCls} value={time} onChange={(e) => setTime(e.target.value)} /></label>
          <label className="block"><span className="mb-1 block text-sm font-medium">Repeat</span><select className={inputCls} value={repeat} onChange={(e) => setRepeat(e.target.value)}><option>Once</option><option>Daily</option><option>Weekly</option><option>Bi-weekly</option></select></label>
          <label className="flex items-center gap-2 pt-6 text-sm"><input type="checkbox" checked={alarm} onChange={(e) => setAlarm(e.target.checked)} /> Alarm on</label>
        </div>
        <label className="mt-3 block"><span className="mb-1 block text-sm font-medium">Note (optional)</span><input className={inputCls} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What to focus on" /></label>
        <div className="mt-3"><Btn onClick={add}>Save reminder</Btn></div>
      </Card>
    </>
  );
}
