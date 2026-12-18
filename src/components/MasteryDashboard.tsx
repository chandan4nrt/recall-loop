"use client";
import { useEffect, useState } from "react";
import { api, type PassageSummary } from "@/lib/client";
import GapAnalysis from "./GapAnalysis";
import PerformanceGraphs from "./PerformanceGraphs";
import PerformanceRadio from "./PerformanceRadio";
import { Busy, Card, Empty, ErrorNote, Pill, metricTone } from "./ui";

type Latest = { gli: number; ddts: number; clbsState: string; composite: number };
type Row = { id: string; title: string; chapterTitle: string; subject: string; currentCycle: number; dueCount: number; blindSpots: number; penaltyPct: number; effective: number | null; latest: Latest | null };
type Point = { at: string; composite: number; gli: number; ddts: number; clbsState: string };
type Series = { passageId: string; chapterTitle: string; subject: string; points: Point[] };
type Upcoming = { id: string; title: string; dueAt: string; status: string; chapterTitle: string; subject: string };
type ExamResult = {
  id: string;
  title: string;
  passageId: string;
  kind: string;
  chapterTitle: string;
  subject: string;
  completedAt: string;
  questions: { id: string; questionId: string; position: number; score: number | null; marks: number; attempted: boolean; outOfSyllabus: boolean; confidence: "low" | "medium" | "high"; missedIdeas: string[] }[];
};
type Data = {
  bloomDepth: number;
  calibration: { highConfidenceQuestions: number; blindSpots: number };
  passages: Row[];
  history: { createdAt: string; composite: number; gli: number; ddts: number; clbsState: string }[];
  series: Series[];
  examResults: ExamResult[];
  upcomingTests: Upcoming[];
};

export default function MasteryDashboard({ passages, selectedId, onSelect }: { passages: PassageSummary[]; selectedId: string; onSelect: (id: string) => void }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setData(null);
    api<Data>(`/api/dashboard${selectedId ? `?passageId=${selectedId}` : ""}`).then(setData).catch((e) => setError((e as Error).message));
  }, [selectedId, passages.length]);

  if (error) return <ErrorNote message={error} />;
  if (!data) return <Busy label="Loading your mastery…" />;
  if (!data.passages.length) return <Empty>Add a passage and write a few questions. Your scores appear here.</Empty>;

  const sel = data.passages.find((p) => p.id === selectedId) ?? data.passages[0];
  const l = sel.latest;

  return (
    <>
      <PerformanceRadio passages={data.passages} upcoming={data.upcomingTests ?? []} />

      <Card title={sel.title}>
        {!l ? (
          <p className="text-sm text-slate-600">No scores yet for this passage. Write questions and get them accepted to start.</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-4">
            <Stat label="Mastery" value={Math.round(l.composite)} suffix="/100" big />
            <Stat label="Generative learning" value={Math.round(l.gli)} suffix="/100" />
            <Stat label="Transfer and difficulty" value={Math.round(l.ddts)} suffix="/100" />
            <div>
              <p className="text-sm text-slate-600">Mental load</p>
              <div className="mt-1">
                <Pill tone={metricTone(l.clbsState)}>{l.clbsState}</Pill>
              </div>
              <p className="mt-1 text-xs text-slate-500">{l.clbsState === "overloaded" ? "Slow down and use smaller steps." : l.clbsState === "underloaded" ? "Raise the difficulty." : "Good balance."}</p>
            </div>
          </div>
        )}
        {sel.penaltyPct > 0 && l && sel.effective !== null && (
          <p className="mt-3 rounded-md bg-amber-50 p-3 text-sm text-amber-900">Confidence is lowered to {Math.round(sel.effective)} (it was {Math.round(l.composite)}) because a streak broke. Answer 3 practice questions at 60% or better to restore it.</p>
        )}
        <p className="mt-4 text-sm text-slate-600">
          Cycle {sel.currentCycle} of 4 · {sel.dueCount} question{sel.dueCount === 1 ? "" : "s"} due · question depth {data.bloomDepth}/6
        </p>
      </Card>

      <PerformanceGraphs series={data.series ?? []} exams={data.examResults ?? []} />
      <GapAnalysis exams={data.examResults ?? []} />

      {data.history.length > 1 && (
        <Card title="Mastery over time (selected chapter)">
          <Spark points={data.history.map((h) => h.composite)} />
        </Card>
      )}

      <Card title="Confidence check">
        <p className="text-sm">
          {data.calibration.highConfidenceQuestions === 0
            ? "You have not marked any question as 'very sure' yet."
            : `You marked ${data.calibration.highConfidenceQuestions} question${data.calibration.highConfidenceQuestions === 1 ? "" : "s"} as very sure. ${data.calibration.blindSpots} of them needed a second look.`}
        </p>
        <p className="mt-1 text-xs text-slate-500">Questions you are very sure about but that check out weak are the ones most worth revisiting.</p>
      </Card>

      <Card title="All passages">
        <ul className="divide-y divide-line">
          {data.passages.map((p) => (
            <li key={p.id}>
              <button onClick={() => onSelect(p.id)} className={`flex w-full items-center justify-between gap-3 py-3 text-left ${p.id === sel.id ? "font-medium" : ""}`}>
                <span>
                  {p.chapterTitle}
                  {p.title !== p.chapterTitle && <span className="font-normal text-slate-600"> — {p.title}</span>}
                </span>
                <span className="flex items-center gap-2 text-sm">
                  {p.blindSpots > 0 && <Pill tone="warn">{p.blindSpots} blind spot{p.blindSpots === 1 ? "" : "s"}</Pill>}
                  {p.dueCount > 0 && <Pill tone="good">{p.dueCount} due</Pill>}
                  <span className="w-12 text-right text-slate-700">{p.latest ? Math.round(p.effective ?? p.latest.composite) : "—"}</span>
                </span>
              </button>
            </li>
          ))}
        </ul>
      </Card>

      <details className="rounded-lg border border-line bg-white p-5 text-sm">
        <summary className="cursor-pointer font-medium">How these scores are worked out</summary>
        <ul className="mt-3 list-disc space-y-1 pl-5 text-slate-700">
          <li>Generative learning: depth of your questions (35%), how many ideas they cover (30%), rebuild accuracy (20%), answers given without hints (15%).</li>
          <li>Transfer and difficulty: accuracy on practice questions weighted by cycle (50%), improvement on harder cycles (30%), steadiness over time (20%).</li>
          <li>Mental load: time taken, rewrites, and hint use. Best when it sits in the middle.</li>
          <li>Mastery: 45% generative learning, 35% transfer, 20% load balance. It sets how soon each question comes back.</li>
        </ul>
      </details>
    </>
  );
}

function Stat({ label, value, suffix, big }: { label: string; value: number; suffix: string; big?: boolean }) {
  return (
    <div>
      <p className="text-sm text-slate-600">{label}</p>
      <p className={`font-display ${big ? "text-5xl" : "text-3xl"} font-semibold leading-none`}>
        {value}
        <span className="ml-1 text-sm font-normal text-slate-500">{suffix}</span>
      </p>
    </div>
  );
}

function Spark({ points }: { points: number[] }) {
  const w = 600;
  const h = 120;
  const max = 100;
  const step = w / Math.max(1, points.length - 1);
  const d = points.map((p, i) => `${i === 0 ? "M" : "L"}${(i * step).toFixed(1)} ${(h - (p / max) * (h - 10) - 5).toFixed(1)}`).join(" ");
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label={`Mastery from ${Math.round(points[0])} to ${Math.round(points[points.length - 1])}`}>
      <line x1="0" y1={h - 5} x2={w} y2={h - 5} stroke="#d9e1e8" />
      <path d={d} fill="none" stroke="#0f766e" strokeWidth="2.5" strokeLinejoin="round" strokeLinecap="round" />
    </svg>
  );
}
