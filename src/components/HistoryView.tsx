"use client";
import { useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import { Busy, Card, Empty, ErrorNote, Pill } from "./ui";

type Row = { date: string; subject: string; topic: string; passage: string; activity: string; minutes: number; score: number | null };

const SUBJECTS_FALLBACK = ["All subjects"];
const color = (s: string) => ["#0f766e", "#7c3aed", "#2563eb", "#b45309", "#be123c"][Math.abs([...s].reduce((a, c) => a + c.charCodeAt(0), 0)) % 5];
const fmt = (iso: string) => { const d = new Date(iso + "T00:00:00"); return d.toLocaleDateString(undefined, { weekday: "short", day: "numeric", month: "short" }); };

export default function HistoryView() {
  const [range, setRange] = useState<"weekly" | "biweekly" | "monthly" | "all">("biweekly");
  const [subject, setSubject] = useState("all");
  const [rows, setRows] = useState<Row[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [now] = useState(() => new Date());
  const today = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;

  useEffect(() => {
    api<{ rows: Row[] }>("/api/history").then((r) => setRows(r.rows ?? [])).catch((e) => { setError(null); setRows([]); void e; });
  }, []);

  const subjects = useMemo(() => {
    const s = Array.from(new Set((rows ?? []).map((r) => r.subject))).filter(Boolean).sort();
    return s.length ? s : SUBJECTS_FALLBACK.filter((x) => x !== "All subjects");
  }, [rows]);

  const filtered = useMemo(() => {
    const all = rows ?? [];
    const days = range === "weekly" ? 7 : range === "biweekly" ? 14 : range === "monthly" ? 30 : 3650;
    const t = new Date(now);
    t.setDate(t.getDate() - days + 1);
    const start = `${t.getFullYear()}-${String(t.getMonth() + 1).padStart(2, "0")}-${String(t.getDate()).padStart(2, "0")}`;
    return all.filter((r) => r.date >= start && r.date <= today && (subject === "all" || r.subject === subject))
      .sort((a, b) => (a.date < b.date ? 1 : -1));
  }, [range, subject, now, today, rows]);

  const bySubject = subjects.map((s) => {
    const items = filtered.filter((r) => r.subject === s);
    return { subject: s, n: items.length, minutes: items.reduce((a, r) => a + r.minutes, 0) };
  }).filter((x) => x.n > 0);
  const totalMin = bySubject.reduce((a, x) => a + x.minutes, 0);

  if (error) return <ErrorNote message={error} />;
  if (!rows) return <Busy label="Loading history…" />;

  return (
    <>
      <Card title="History">
        <div className="flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="flex flex-wrap gap-2">
              {([["weekly", "Weekly"], ["biweekly", "Bi-weekly"], ["monthly", "Monthly"], ["all", "All"]] as const).map(([v, l]) => (
                <button key={v} onClick={() => setRange(v)} className={`rounded-md border px-3 py-1.5 text-sm font-medium ${range === v ? "border-accent bg-accent-soft text-accent-deep" : "border-line bg-white text-ink"}`}>{l}</button>
              ))}
            </div>
            <p className="mt-2 text-sm text-slate-600">Showing {filtered.length} session{filtered.length === 1 ? "" : "s"}{range !== "all" ? ` in the last ${range === "weekly" ? "7" : range === "biweekly" ? "14" : "30"} days` : ""}.</p>
          </div>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Subject</span>
            <select className="rounded-md border border-line bg-white px-2 py-2 text-sm" value={subject} onChange={(e) => setSubject(e.target.value)}>
              <option value="all">All subjects</option>
              {subjects.map((s) => <option key={s} value={s}>{s}</option>)}
            </select>
          </label>
        </div>
      </Card>

      <Card title="Learnt by subject">
        {bySubject.length === 0 ? <Empty>No sessions in this range yet.</Empty> : (
          <div className="grid gap-3 sm:grid-cols-2">{bySubject.map((b) => (
            <div key={b.subject} className="rounded-md border border-line p-3">
              <div className="flex items-center justify-between text-sm"><span className="inline-flex items-center gap-2 font-medium"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color(b.subject) }} />{b.subject}</span><span className="text-slate-500">{b.n} sessions · {b.minutes} min</span></div>
              <div className="mt-2 h-2 overflow-hidden rounded-full bg-desk"><div className="h-full rounded-full bg-accent" style={{ width: `${totalMin ? (b.minutes / totalMin) * 100 : 0}%` }} /></div>
            </div>
          ))}</div>
        )}
      </Card>

      <Card title="Past topics">
        {filtered.length === 0 ? <Empty>No study history yet. Your real sessions will appear here.</Empty> : (
          <div className="space-y-4">{subjects.filter((s) => filtered.some((r) => r.subject === s)).map((s) => (
            <div key={s}>
              <h3 className="mb-1 flex items-center gap-2 font-semibold"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ background: color(s) }} />{s}</h3>
              <ul className="divide-y divide-line">{filtered.filter((r) => r.subject === s).map((r, i) => (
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
