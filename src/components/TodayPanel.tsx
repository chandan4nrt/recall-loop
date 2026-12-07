"use client";
import { useCallback, useEffect, useState } from "react";
import { api, post } from "@/lib/client";
import { Btn, Busy, Card, ErrorNote, Pill } from "./ui";

type Progress = {
  streak: { current: number; best: number; freezes: number; brokenStreak: number };
  xp: number;
  level: number;
  goal: { target: number; today: number; met: boolean };
  notice: { type: "broken"; previousStreak: number; missedDays: number; penalty?: { passageId: string; title: string; pct: number } } | { type: "freeze_used" } | { type: "repaired" } | null;
  revisionNeeded: { passageId: string; title: string; penaltyPct: number; confidence: number | null; storedConfidence: number | null }[];
  badges: { id: string; label: string; earned: boolean }[];
};
type Schedule = { quizzes: { id: string; passageId: string; title: string; kind: string; isDue: boolean; dueAt: string }[]; practice: { passageId: string; title: string; dueCount: number }[] };

export default function TodayPanel({ onGo }: { onGo: (tab: "practice" | "quiz" | "games", passageId: string) => void }) {
  const [p, setP] = useState<Progress | null>(null);
  const [s, setS] = useState<Schedule | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const [a, b] = await Promise.all([api<Progress>("/api/progress"), api<Schedule>("/api/schedule")]);
      setP(a);
      setS(b);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorNote message={error} />;
  if (!p || !s) return <Busy label="Loading today…" />;
  const n = p.notice;
  const goalPct = Math.min(100, Math.round((p.goal.today / p.goal.target) * 100));

  return (
    <>
      {n && (
        <div role="status" className={`rounded-md border p-3 text-sm ${n.type === "repaired" ? "border-accent/40 bg-accent-soft text-accent-deep" : "border-amber-300 bg-amber-50 text-amber-900"}`}>
          {n.type === "freeze_used" && <p>You missed a day, but a streak freeze kept your streak safe. You have {p.streak.freezes} left.</p>}
          {n.type === "repaired" && <p>Streak repaired. You doubled your goal and your streak is back.</p>}
          {n.type === "broken" && (
            <p>
              Your {n.previousStreak}-day streak ended after {n.missedDays} missed day{n.missedDays === 1 ? "" : "s"}.{" "}
              {n.penalty ? `Memory fades without practice, so your confidence on “${n.penalty.title}” dropped by ${n.penalty.pct}%. A short revision brings it back.` : "Start a new one today."}
            </p>
          )}
          <button className="mt-1 text-xs underline" onClick={async () => { await post("/api/progress/dismiss", {}); void load(); }}>Dismiss</button>
        </div>
      )}

      <div className="grid gap-4 sm:grid-cols-3">
        <Card>
          <p className="text-sm text-slate-600">Streak</p>
          <p className="font-display text-5xl font-semibold leading-none">{p.streak.current}<span className="ml-1 text-sm font-normal text-slate-500">day{p.streak.current === 1 ? "" : "s"}</span></p>
          <p className="mt-1 text-xs text-slate-500">Best {p.streak.best} · {p.streak.freezes} freeze{p.streak.freezes === 1 ? "" : "s"}</p>
        </Card>
        <Card>
          <p className="text-sm text-slate-600">Level {p.level}</p>
          <p className="font-display text-5xl font-semibold leading-none">{p.xp}<span className="ml-1 text-sm font-normal text-slate-500">XP</span></p>
        </Card>
        <Card>
          <p className="text-sm text-slate-600">Today's goal</p>
          <p className="font-display text-3xl font-semibold leading-none">{p.goal.today}<span className="text-sm font-normal text-slate-500"> / {p.goal.target} XP</span></p>
          <div className="mt-2 h-2 overflow-hidden rounded-full bg-desk" role="progressbar" aria-valuenow={goalPct} aria-valuemin={0} aria-valuemax={100} aria-label="Daily goal"><div className="h-full rounded-full bg-accent" style={{ width: `${goalPct}%` }} /></div>
          <p className="mt-1 text-xs text-slate-500">{p.goal.met ? "Goal met. Your streak is safe today." : "Reach the goal to keep your streak."}</p>
        </Card>
      </div>

      {p.revisionNeeded.length > 0 && (
        <Card title="Revision needed">
          <ul className="divide-y divide-line">
            {p.revisionNeeded.map((r) => (
              <li key={r.passageId} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div>
                  <p className="font-medium">{r.title}</p>
                  <p className="text-slate-600">Confidence {r.confidence === null ? "—" : Math.round(r.confidence)}{r.storedConfidence !== null && <> (was {Math.round(r.storedConfidence)})</>}. Answer 3 practice questions at 60% or better to restore it.</p>
                </div>
                <Btn onClick={() => onGo("practice", r.passageId)}>Revise now</Btn>
              </li>
            ))}
          </ul>
        </Card>
      )}

      <Card title="Coming up">
        {s.quizzes.length === 0 && s.practice.length === 0 ? <p className="text-sm text-slate-600">Nothing scheduled. Write questions on a passage and a quiz is booked a few days later.</p> : (
          <ul className="divide-y divide-line">
            {s.quizzes.map((q) => (
              <li key={q.id} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div><p className="font-medium">{q.title}</p><p className="text-slate-600">{q.isDue ? <Pill tone="good">Ready now</Pill> : `Opens ${new Date(q.dueAt).toLocaleDateString()}`}</p></div>
                <Btn variant={q.isDue ? "primary" : "ghost"} onClick={() => onGo("quiz", q.passageId)}>{q.isDue ? "Start quiz" : "Open"}</Btn>
              </li>
            ))}
            {s.practice.map((x) => (
              <li key={x.passageId} className="flex items-center justify-between gap-3 py-2 text-sm">
                <div><p className="font-medium">{x.title}</p><p className="text-slate-600">{x.dueCount} practice question{x.dueCount === 1 ? "" : "s"} due</p></div>
                <Btn onClick={() => onGo("practice", x.passageId)}>Practise</Btn>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="Badges">
        <ul className="flex flex-wrap gap-2 text-sm">{p.badges.map((b) => <li key={b.id}><Pill tone={b.earned ? "good" : "neutral"}>{b.earned ? "✓ " : ""}{b.label}</Pill></li>)}</ul>
      </Card>
    </>
  );
}
