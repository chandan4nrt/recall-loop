"use client";
import { useEffect, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { Card } from "./ui";

type Point = { at: string; composite: number; gli: number; ddts: number; clbsState: string };
type Series = { passageId: string; chapterTitle: string; subject: string; points: Point[] };
type ExamResult = {
  id: string;
  title: string;
  passageId: string;
  chapterTitle: string;
  subject: string;
  completedAt: string;
  questions: { id: string; position: number; score: number | null; marks: number; attempted: boolean; outOfSyllabus: boolean }[];
};
type Item = { label: string; value: number; hasData: boolean };
type GraphId = "wagon" | "manhattan" | "worm" | "pitch";
type Scope = "chapter" | "subject" | "overall";

const PALETTE = ["#7c3aed", "#0891b2", "#e11d48", "#65a30d", "#ea580c", "#2563eb", "#c026d3", "#0d9488"];

function color(i: number) {
  return PALETTE[i % PALETTE.length];
}

function aggregate(group: Series[], label: string, id: string): Series {
  const sorted = group.map((series) => [...series.points].sort((a, b) => a.at.localeCompare(b.at)));
  const iterationCount = Math.max(0, ...sorted.map((points) => points.length));
  const points = Array.from({ length: iterationCount }, (_, iteration) => {
      const values = sorted.flatMap((entries) => entries[iteration] ? [entries[iteration]] : []);
      const mean = (pick: (point: Point) => number) => values.reduce((sum, point) => sum + pick(point), 0) / values.length;
      const states = new Map<string, number>();
      for (const point of values) states.set(point.clbsState, (states.get(point.clbsState) ?? 0) + 1);
      const clbsState = [...states.entries()].sort((a, b) => b[1] - a[1])[0]?.[0] ?? "unknown";
      return {
        at: values[values.length - 1]?.at ?? "",
        composite: mean((point) => point.composite),
        gli: mean((point) => point.gli),
        ddts: mean((point) => point.ddts),
        clbsState,
      };
    });
  return { passageId: id, chapterTitle: label, subject: label, points };
}

function groupBy(series: Series[], keyFor: (series: Series) => string, labelFor: (series: Series) => string): Series[] {
  const groups = new Map<string, Series[]>();
  for (const item of series) groups.set(keyFor(item), [...(groups.get(keyFor(item)) ?? []), item]);
  return [...groups.entries()].map(([key, group]) => aggregate(group, labelFor(group[0]), key));
}

function latestItems(series: Series[]): Item[] {
  return series.map((item) => ({
    label: item.chapterTitle,
    value: Math.round(item.points[item.points.length - 1]?.composite ?? 0),
    hasData: item.points.length > 0,
  }));
}

function scopeLabel(scope: Scope) {
  if (scope === "chapter") return "Chapter performance";
  if (scope === "subject") return "Whole-subject comparison";
  return "Overall performance";
}

export default function PerformanceGraphs({ series, exams = [] }: { series: Series[]; exams?: ExamResult[] }) {
  const [scope, setScope] = useState<Scope>("chapter");
  const [subject, setSubject] = useState("all");
  const [chapter, setChapter] = useState("all");
  const [fullscreen, setFullscreen] = useState<GraphId | null>(null);
  const [selectedExamId, setSelectedExamId] = useState("");

  const subjects = useMemo(() => ["all", ...Array.from(new Set(series.map((item) => item.subject))).sort()], [series]);
  const chapters = useMemo(() => {
    const source = subject === "all" ? series : series.filter((item) => item.subject === subject);
    return ["all", ...Array.from(new Set(source.map((item) => item.chapterTitle))).sort()];
  }, [series, subject]);

  const filtered = useMemo(
    () => series.filter((item) => (subject === "all" || item.subject === subject) && (chapter === "all" || item.chapterTitle === chapter)),
    [series, subject, chapter],
  );
  const chartSeries = useMemo(() => {
    if (scope === "overall") return series.length ? [aggregate(series, "Overall", "overall")] : [];
    if (scope === "subject") return groupBy(series, (item) => item.subject, (item) => item.subject);
    return groupBy(filtered, (item) => `${item.subject}\u0000${item.chapterTitle}`, (item) => (
      subject === "all" ? `${item.subject} · ${item.chapterTitle}` : item.chapterTitle
    ));
  }, [series, filtered, scope, subject]);

  const chartItems = useMemo(() => latestItems(chartSeries), [chartSeries]);
  const hasData = chartSeries.some((item) => item.points.length > 0);
  const selectedExam = exams.find((exam) => exam.id === selectedExamId) ?? exams[0] ?? null;

  useEffect(() => {
    if (!fullscreen) return;
    const oldOverflow = document.body.style.overflow;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setFullscreen(null);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [fullscreen]);

  const chart = (id: GraphId, large = false) => {
    if (id === "wagon") return <WagonWheel items={chartItems} large={large} />;
    if (id === "manhattan") return <Manhattan items={chartItems} large={large} />;
    if (id === "worm") return <Worm series={chartSeries} large={large} />;
    return <PitchMap exams={exams} selectedExam={selectedExam} onSelectExam={setSelectedExamId} large={large} />;
  };
  const graphTitles: Record<GraphId, { title: string; subtitle: string }> = {
    wagon: { title: "Wagon Wheel", subtitle: "Latest score by chapter, subject, or overall" },
    manhattan: { title: "Manhattan Chart", subtitle: "Compare latest scores across the selected scope" },
    worm: { title: "Worm Graph", subtitle: "Mastery trend across each recorded iteration" },
    pitch: { title: "Exam Pitch Map", subtitle: "One ball per question · outcome by score · out-of-syllabus questions land short" },
  };

  return (
    <>
      <Card title="Performance graphs · Cricket view">
        <div className="mb-4 flex flex-wrap items-end gap-3 rounded-xl bg-gradient-to-r from-indigo-50 via-cyan-50 to-lime-50 p-3">
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
            Analysis view
            <select className="rounded-md border border-indigo-200 bg-white px-2.5 py-2 text-sm text-slate-800 focus:border-indigo-500" value={scope} onChange={(event) => setScope(event.target.value as Scope)}>
              <option value="chapter">Chapter-wise iterations</option>
              <option value="subject">Whole-subject comparison</option>
              <option value="overall">Overall performance</option>
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
            Subject filter
            <select disabled={scope !== "chapter"} className="rounded-md border border-indigo-200 bg-white px-2.5 py-2 text-sm text-slate-800 disabled:bg-slate-100 disabled:text-slate-400" value={subject} onChange={(event) => { setSubject(event.target.value); setChapter("all"); }}>
              {subjects.map((item) => <option key={item} value={item}>{item === "all" ? "All subjects" : item}</option>)}
            </select>
          </label>
          <label className="flex flex-col gap-1 text-xs font-medium text-slate-600">
            Chapter filter
            <select disabled={scope !== "chapter"} className="rounded-md border border-indigo-200 bg-white px-2.5 py-2 text-sm text-slate-800 disabled:bg-slate-100 disabled:text-slate-400" value={chapter} onChange={(event) => setChapter(event.target.value)}>
              {chapters.map((item) => <option key={item} value={item}>{item === "all" ? "All chapters" : item}</option>)}
            </select>
          </label>
          <p className="ml-auto self-center text-xs text-slate-600">{scopeLabel(scope)} · click a chart to expand</p>
        </div>
        {!hasData && <p className="mb-3 rounded-lg border border-dashed border-indigo-200 bg-indigo-50 px-3 py-2 text-sm text-indigo-900">No performance iterations yet. Complete a practice session to start your charts.</p>}

        <div className="grid gap-4 xl:grid-cols-2">
          {(Object.keys(graphTitles) as GraphId[]).map((id) => (
            <GraphTile key={id} id={id} title={graphTitles[id].title} subtitle={graphTitles[id].subtitle} onOpen={setFullscreen}>
              {chart(id)}
              {id === "worm" && <Legend series={chartSeries} />}
            </GraphTile>
          ))}
        </div>
      </Card>

      {fullscreen && (
        <div className="fixed inset-0 z-[100] flex flex-col overflow-y-auto bg-slate-950/95 p-3 backdrop-blur-sm sm:p-6" role="dialog" aria-modal="true" aria-labelledby="fullscreen-chart-title">
          <div className="mx-auto flex min-h-full w-full max-w-[1600px] flex-1 flex-col rounded-2xl border border-white/15 bg-gradient-to-br from-slate-50 via-white to-indigo-50 p-4 shadow-2xl sm:p-7">
            <div className="mb-4 flex items-start justify-between gap-4 border-b border-indigo-100 pb-4">
              <div>
                <p className="text-xs font-bold uppercase tracking-[0.2em] text-indigo-600">{scopeLabel(scope)}</p>
                <h2 id="fullscreen-chart-title" className="mt-1 text-2xl font-bold text-slate-900">{graphTitles[fullscreen].title}</h2>
                <p className="mt-1 text-sm text-slate-600">{graphTitles[fullscreen].subtitle}</p>
              </div>
              <button type="button" onClick={() => setFullscreen(null)} aria-label="Close full-screen chart" className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-700 shadow-sm hover:bg-slate-100">
                Close <span aria-hidden="true">×</span>
              </button>
            </div>
            {!hasData && <p className="mb-3 text-sm text-indigo-900">No performance iterations yet. This chart will fill in as you practice.</p>}
            <div className="my-auto min-h-0 flex-1 overflow-auto rounded-xl border border-indigo-100 bg-white/80 p-2 sm:p-5">
              {chart(fullscreen, true)}
              {fullscreen === "worm" && <Legend series={chartSeries} />}
            </div>
          </div>
        </div>
      )}
    </>
  );
}

function GraphTile({ id, title, subtitle, children, onOpen }: { id: GraphId; title: string; subtitle: string; children: ReactNode; onOpen: (id: GraphId) => void }) {
  const openOnKey = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      onOpen(id);
    }
  };
  return (
    <section className="overflow-hidden rounded-xl border border-indigo-100 bg-gradient-to-br from-white via-indigo-50/40 to-cyan-50/70 p-3 shadow-sm transition hover:border-indigo-300 hover:shadow-md sm:p-4">
      <header className="mb-2 flex items-start justify-between gap-2">
        <div>
          <h3 className="font-semibold text-slate-900">{title}</h3>
          <p className="text-xs text-slate-500">{subtitle}</p>
        </div>
        <button type="button" onClick={() => onOpen(id)} aria-label={`Expand ${title} to full screen`} className="shrink-0 rounded-md border border-indigo-200 bg-white px-2.5 py-1.5 text-xs font-semibold text-indigo-700 hover:bg-indigo-50">
          ⛶ Expand
        </button>
      </header>
      <div role="button" tabIndex={0} aria-label={`Open ${title} full screen`} onClick={() => onOpen(id)} onKeyDown={openOnKey} className="cursor-zoom-in rounded-lg bg-white/80 p-1 outline-none focus:ring-2 focus:ring-indigo-400">
        {children}
      </div>
    </section>
  );
}

function WagonWheel({ items, large }: { items: Item[]; large: boolean }) {
  const size = large ? 560 : 340;
  const cx = size / 2;
  const cy = size / 2;
  const r = large ? 205 : 125;
  const inner = large ? 46 : 32;
  const visible = items.length ? items : [{ label: "No iterations", value: 0, hasData: false }];
  const sweep = (Math.PI * 2) / Math.max(visible.length, 1);
  return (
    <div className="mx-auto w-full max-w-[620px]">
      <svg viewBox={`0 0 ${size} ${size}`} className="mx-auto w-full" role="img" aria-label="Wagon wheel of latest student performance scores">
        {[25, 50, 75, 100].map((tick) => <g key={tick}><circle cx={cx} cy={cy} r={inner + ((r - inner) * tick) / 100} fill="none" stroke="#c7d2fe" strokeDasharray={tick === 100 ? undefined : "3 5"} /><text x={cx + 4} y={cy - (inner + ((r - inner) * tick) / 100) + 4} fontSize={large ? 12 : 9} fill="#64748b">{tick}</text></g>)}
        {visible.map((item, index) => {
          const a0 = -Math.PI / 2 + index * sweep;
          const a1 = a0 + sweep - Math.min(0.035, sweep * 0.1);
          const rr = inner + ((r - inner) * Math.max(0, Math.min(100, item.value))) / 100;
          const x1 = cx + rr * Math.cos(a0); const y1 = cy + rr * Math.sin(a0);
          const x2 = cx + rr * Math.cos(a1); const y2 = cy + rr * Math.sin(a1);
          const xi = cx + inner * Math.cos(a0); const yi = cy + inner * Math.sin(a0);
          const xj = cx + inner * Math.cos(a1); const yj = cy + inner * Math.sin(a1);
          const mid = (a0 + a1) / 2;
          const lx = cx + (r + (large ? 32 : 22)) * Math.cos(mid);
          const ly = cy + (r + (large ? 32 : 22)) * Math.sin(mid);
          const path = `M ${xi} ${yi} L ${x1} ${y1} A ${rr} ${rr} 0 0 1 ${x2} ${y2} L ${xj} ${yj} A ${inner} ${inner} 0 0 0 ${xi} ${yi} Z`;
          return (
            <g key={`${item.label}-${index}`}>
              <path d={path} fill={item.hasData ? color(index) : "#cbd5e1"} fillOpacity={item.hasData ? 0.82 : 0.3} stroke="white" strokeWidth="2"><title>{item.label}: {item.value}/100</title></path>
              {visible.length <= 14 && <text x={lx} y={ly} textAnchor="middle" dominantBaseline="middle" fontSize={large ? 11 : 8} fill="#334155">{item.label.slice(0, large ? 16 : 10)}</text>}
            </g>
          );
        })}
        <circle cx={cx} cy={cy} r={inner - 3} fill="#312e81" stroke="#a5b4fc" strokeWidth="3" />
        <text x={cx} y={cy - 2} textAnchor="middle" dominantBaseline="middle" fontSize={large ? 14 : 10} fontWeight="bold" fill="white">SCORE</text>
        <text x={cx} y={cy + (large ? 20 : 15)} textAnchor="middle" fontSize={large ? 11 : 8} fill="#c7d2fe">/ 100</text>
      </svg>
      {visible.length > 14 && <LegendFromItems items={visible} />}
    </div>
  );
}

function Manhattan({ items, large }: { items: Item[]; large: boolean }) {
  const w = Math.max(large ? 760 : 520, items.length * (large ? 72 : 54));
  const h = large ? 440 : 280;
  const pad = { top: 24, right: 24, bottom: large ? 100 : 82, left: 38 };
  const plotH = h - pad.top - pad.bottom;
  const plotW = w - pad.left - pad.right;
  const slot = plotW / Math.max(items.length, 1);
  const bw = Math.max(8, slot * 0.64);
  const visible = items.length ? items : [{ label: "No data", value: 0, hasData: false }];
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${w} ${h}`} className={`w-full ${large ? "min-w-[760px]" : "min-w-[520px]"}`} role="img" aria-label="Manhattan chart comparing latest scores">
        {[0, 25, 50, 75, 100].map((tick) => {
          const y = pad.top + plotH * (1 - tick / 100);
          return <g key={tick}><line x1={pad.left} y1={y} x2={w - pad.right} y2={y} stroke={tick === 0 ? "#64748b" : "#e0e7ff"} strokeDasharray={tick === 0 ? undefined : "4 5"} /><text x={pad.left - 8} y={y + 4} textAnchor="end" fontSize={large ? 13 : 10} fill="#64748b">{tick}</text></g>;
        })}
        {visible.map((item, index) => {
          const x = pad.left + slot * index + (slot - bw) / 2;
          const bh = plotH * Math.max(0, Math.min(100, item.value)) / 100;
          const y = pad.top + plotH - bh;
          return (
            <g key={`${item.label}-${index}`}>
              <defs><linearGradient id={`bar-${index}-${large ? "large" : "small"}`} x1="0" x2="0" y1="0" y2="1"><stop offset="0%" stopColor={color(index)} /><stop offset="100%" stopColor="#312e81" /></linearGradient></defs>
              <rect x={x} y={y} width={bw} height={Math.max(bh, item.hasData ? 2 : 1)} rx={Math.min(8, bw / 3)} fill={item.hasData ? `url(#bar-${index}-${large ? "large" : "small"})` : "#cbd5e1"}><title>{item.label}: {item.value}/100</title></rect>
              <text x={x + bw / 2} y={Math.max(pad.top + 13, y - 7)} textAnchor="middle" fontSize={large ? 13 : 10} fontWeight="bold" fill="#334155">{item.value}</text>
              <text transform={`rotate(-38 ${x + bw / 2} ${h - pad.bottom + 14})`} x={x + bw / 2} y={h - pad.bottom + 14} textAnchor="end" fontSize={large ? 12 : 9} fill="#475569">{item.label.slice(0, large ? 24 : 16)}</text>
            </g>
          );
        })}
        <text x={pad.left - 10} y={pad.top - 8} textAnchor="end" fontSize={large ? 12 : 10} fill="#64748b">Score</text>
      </svg>
    </div>
  );
}

function Worm({ series, large }: { series: Series[]; large: boolean }) {
  const w = large ? 1200 : 620;
  const h = large ? 560 : 300;
  const pad = { top: 24, right: 24, bottom: 46, left: 44 };
  const plotW = w - pad.left - pad.right;
  const plotH = h - pad.top - pad.bottom;
  const maxLen = Math.max(2, ...series.map((item) => item.points.length));
  const xFor = (index: number) => pad.left + (index * plotW) / Math.max(1, maxLen - 1);
  const yFor = (score: number) => pad.top + plotH * (1 - Math.max(0, Math.min(100, score)) / 100);
  const ticks = Array.from(new Set([0, maxLen - 1, ...Array.from({ length: Math.min(maxLen, 7) }, (_, i) => Math.round(i * (maxLen - 1) / Math.max(1, Math.min(maxLen, 7) - 1)))]));
  return (
    <div className="overflow-x-auto">
      <svg viewBox={`0 0 ${w} ${h}`} className={`w-full ${large ? "min-w-[850px]" : "min-w-[520px]"}`} role="img" aria-label="Worm graph showing student performance by iteration">
        {[0, 25, 50, 75, 100].map((tick) => <g key={tick}><line x1={pad.left} y1={yFor(tick)} x2={w - pad.right} y2={yFor(tick)} stroke="#e0e7ff" strokeDasharray="4 5" /><text x={pad.left - 8} y={yFor(tick) + 4} textAnchor="end" fontSize={large ? 13 : 10} fill="#64748b">{tick}</text></g>)}
        {ticks.map((tick) => <g key={tick}><line x1={xFor(tick)} y1={pad.top} x2={xFor(tick)} y2={h - pad.bottom} stroke="#f1f5f9" /><text x={xFor(tick)} y={h - 14} textAnchor="middle" fontSize={large ? 12 : 9} fill="#64748b">Iter {tick + 1}</text></g>)}
        {series.map((item, seriesIndex) => {
          if (!item.points.length) return null;
          const line = item.points.map((point, index) => `${index === 0 ? "M" : "L"} ${xFor(index).toFixed(1)} ${yFor(point.composite).toFixed(1)}`).join(" ");
          const fill = `${line} L ${xFor(item.points.length - 1)} ${yFor(0)} L ${xFor(0)} ${yFor(0)} Z`;
          return (
            <g key={item.passageId}>
              <path d={fill} fill={color(seriesIndex)} fillOpacity="0.08" />
              <path d={line} fill="none" stroke={color(seriesIndex)} strokeWidth={large ? 4 : 3} strokeLinejoin="round" strokeLinecap="round" />
              {item.points.map((point, index) => (
                <circle key={`${point.at}-${index}`} cx={xFor(index)} cy={yFor(point.composite)} r={large ? 6 : 4} fill={color(seriesIndex)} stroke="white" strokeWidth="2">
                  <title>{item.chapterTitle} · Iteration {index + 1}: {Math.round(point.composite)}/100 · {point.at.slice(0, 10)}</title>
                </circle>
              ))}
            </g>
          );
        })}
      </svg>
    </div>
  );
}

function PitchMap({ exams, selectedExam, onSelectExam, large }: { exams: ExamResult[]; selectedExam: ExamResult | null; onSelectExam: (id: string) => void; large: boolean }) {
  const w = large ? 1000 : 640;
  const h = large ? 960 : 640;
  const cx = w / 2;
  const pitchLeft = w * 0.22;
  const pitchWidth = w * 0.56;
  const pitchTop = h * 0.13;
  const pitchBottom = h * 0.72;
  const pitchHeight = pitchBottom - pitchTop;
  const zoneHeight = pitchHeight / 4;
  const outcomes = selectedExam?.questions ?? [];
  const inSyllabus = outcomes.filter((q) => !q.outOfSyllabus);
  const dots = inSyllabus.filter((q) => q.attempted && (q.score ?? 0) === 0).length;
  const runs = inSyllabus.filter((q) => q.attempted && (q.score ?? 0) > 0 && (q.score ?? 0) < 1).length;
  const boundaries = inSyllabus.filter((q) => q.attempted && (q.score ?? 0) >= 1).length;
  const wickets = inSyllabus.filter((q) => !q.attempted).length;

  const zones = [
    { name: "Over Pitched", top: pitchTop, bottom: pitchTop + zoneHeight, color: "#f59e0b" },
    { name: "Full", top: pitchTop + zoneHeight, bottom: pitchTop + zoneHeight * 2, color: "#22c55e" },
    { name: "Good", top: pitchTop + zoneHeight * 2, bottom: pitchTop + zoneHeight * 3, color: "#ef4444" },
    { name: "Short", top: pitchTop + zoneHeight * 3, bottom: pitchBottom, color: "#4f46e5" },
  ];

  const ballStyle = (question: ExamResult["questions"][number]) => {
    if (question.outOfSyllabus) return { fill: "#facc15", stroke: "#854d0e", label: "Short pitch · out of syllabus" };
    if (!question.attempted) return { fill: "#f1f5f9", stroke: "#94a3b8", label: "Unattempted · no score" };
    const score = question.score ?? 0;
    if (score >= 1) return { fill: "#fbbf24", stroke: "#b45309", label: "Boundary" };
    if (score > 0.5) return { fill: "#a855f7", stroke: "#6b21a8", label: "Run" };
    if (score > 0) return { fill: "#3b82f6", stroke: "#1e40af", label: "Run" };
    return { fill: "#ef4444", stroke: "#b91c1c", label: "Dot" };
  };

  const zoneForIndex = (index: number) => {
    if (outcomes[index]?.outOfSyllabus) return zones[3];
    return zones[Math.min(3, Math.floor((index / Math.max(outcomes.length, 1)) * 4))];
  };

  return (
    <div className="mx-auto w-full max-w-[1050px] relative">
      {exams.length > 0 && (
        <label className="mb-2 flex items-center gap-2 text-sm font-medium text-slate-700">
          Exam
          <select value={selectedExam?.id ?? ""} onClick={(event) => event.stopPropagation()} onChange={(event) => onSelectExam(event.target.value)} className="min-w-0 flex-1 rounded-md border border-indigo-200 bg-white px-3 py-2 text-sm">
            {exams.map((exam) => <option key={exam.id} value={exam.id}>{exam.title} · {exam.chapterTitle} · {new Date(exam.completedAt).toLocaleDateString()}</option>)}
          </select>
        </label>
      )}
      {!selectedExam ? (
        <div className="flex min-h-[300px] items-center justify-center rounded-xl bg-gradient-to-br from-emerald-900 to-green-700 p-6 text-center text-sm font-medium text-white">
          Finish an exam to see one ball for each question on the pitch map.
        </div>
      ) : (
        <>
          <div className="absolute flex flex-col justify-between items-end pr-4 text-xs font-medium text-slate-400 pointer-events-none" style={{ top: pitchTop, bottom: h - pitchBottom, left: 0, width: 64 }}>
            {["STUMPS", "2m", "4m", "6m", "8m", "HALFWAY"].map((label, i) => (
              <span key={label} style={{ opacity: i === 0 ? 1 : 0.85 }}>
                {label}
              </span>
            ))}
          </div>

          <div className="overflow-x-auto rounded-xl border border-emerald-950 bg-emerald-950 shadow-inner relative">
            <svg viewBox={`0 0 ${w} ${h}`} className={`mx-auto block w-full ${large ? "min-w-[760px]" : "min-w-[500px]"}`} role="img" aria-label={`Exam pitch map for ${selectedExam.title}, showing ${outcomes.length} question outcomes`}>
              <defs>
                <filter id={`ball-shadow-${large ? "large" : "small"}`} x="-50%" y="-50%" width="200%" height="200%">
                  <feDropShadow dx="2" dy="3" stdDeviation="2" floodColor="#052e16" floodOpacity="0.8" />
                </filter>
              </defs>
              <rect width={w} height={h} fill="#14532d" />
              <ellipse cx={cx} cy={h * 0.52} rx={w * 0.47} ry={h * 0.42} fill="none" stroke="#bbf7d0" strokeOpacity="0.25" strokeWidth={large ? 6 : 3} />
              <ellipse cx={cx} cy={h * 0.52} rx={w * 0.4} ry={h * 0.35} fill="none" stroke="#bbf7d0" strokeOpacity="0.15" strokeWidth={large ? 3 : 2} />
              <polygon points={`${w * 0.25},${pitchTop} ${w * 0.75},${pitchTop} ${w * 0.84},${pitchBottom} ${w * 0.16},${pitchBottom}`} fill="#c4a484" stroke="#fef3c7" strokeOpacity="0.85" strokeWidth={large ? 4 : 2} />
              {zones.map((zone, i) => (
                <text key={i} x={cx} y={(zone.top + zone.bottom) / 2 + 6} textAnchor="middle" fontSize={large ? 20 : 12} fontWeight="bold" letterSpacing="1" fill={zone.color} fillOpacity="0.95">
                  {zone.name}
                </text>
              ))}

              <line x1={pitchLeft - 15} y1={pitchTop + 22} x2={pitchLeft + pitchWidth + 15} y2={pitchTop + 22} stroke="#fff7ed" strokeWidth={large ? 3 : 2} />
              <line x1={pitchLeft - 15} y1={pitchBottom - 22} x2={pitchLeft + pitchWidth + 15} y2={pitchBottom - 22} stroke="#fff7ed" strokeWidth={large ? 3 : 2} />
              <line x1={pitchLeft - 15} y1={pitchTop + 18} x2={pitchLeft + pitchWidth + 15} y2={pitchTop + 18} stroke="#fff7ed" strokeWidth="3" />
              <line x1={pitchLeft - 15} y1={pitchBottom - 18} x2={pitchLeft + pitchWidth + 15} y2={pitchBottom - 18} stroke="#fff7ed" strokeWidth="3" />
              <g stroke="#1e293b" strokeWidth={large ? 5 : 3} strokeLinecap="round">
                <line x1={cx - 9} y1={pitchTop - 16} x2={cx - 9} y2={pitchTop - 3} />
                <line x1={cx} y1={pitchTop - 16} x2={cx} y2={pitchTop - 3} />
                <line x1={cx + 9} y1={pitchTop - 16} x2={cx + 9} y2={pitchTop - 3} />
                <line x1={cx - 11} y1={pitchTop - 3} x2={cx + 11} y2={pitchTop - 3} strokeWidth={large ? 3 : 2} />
              </g>

              <g transform={`translate(${cx}, ${pitchTop - 56})`} filter={`url(#ball-shadow-${large ? "large" : "small"})`}>
                <circle cx={0} cy={-16} r={large ? 12 : 8} fill="#f59e0b" stroke="#b45309" strokeWidth={2} />
                <rect x={large ? -7 : -4} y={large ? -5 : -3} width={large ? 14 : 8} height={large ? 24 : 16} fill="#dc2626" rx={2} />
                <path d={`M${large ? -7 : -4},${large ? 3 : 2} L${large ? -17 : -11},${large ? 7 : 4}`} stroke="#dc2626" strokeWidth={large ? 4 : 2} strokeLinecap="round" />
                <path d={`M${large ? 7 : 4},${large ? 3 : 2} L${large ? 17 : 11},${large ? 7 : 4}`} stroke="#dc2626" strokeWidth={large ? 4 : 2} strokeLinecap="round" />
                <path d={`M${large ? -3 : -2},${large ? 20 : 13} L${large ? -3 : -2},${large ? 32 : 21}`} stroke="#dc2626" strokeWidth={large ? 4 : 2} strokeLinecap="round" />
                <path d={`M${large ? 3 : 2},${large ? 20 : 13} L${large ? 3 : 2},${large ? 32 : 21}`} stroke="#dc2626" strokeWidth={large ? 4 : 2} strokeLinecap="round" />
                <path d={`M${large ? -11 : -7},${large ? 5 : 3} L${large ? -23 : -15},${large ? 0 : 0} L${large ? -25 : -16},${large ? 4 : 2} L${large ? -11 : -7},${large ? 7 : 4} Z`} fill="#374151" />
              </g>

              {outcomes.map((question, index) => {
                const style = ballStyle(question);
                const zone = zoneForIndex(index);
                const jitterX = Math.sin(index * 2.3) * pitchWidth * 0.07;
                const jitterY = Math.cos(index * 1.7) * 10;
                const x = cx + jitterX + ((index % 3) - 1) * pitchWidth * 0.05;
                const y = (zone.top + zone.bottom) / 2 + jitterY;
                const radius = large ? 16 : 11;
                return (
                  <g key={question.id}>
                    <title>{`Question ${question.position}: ${style.label}`}</title>
                    <circle cx={x} cy={y} r={radius} fill={style.fill} stroke={style.stroke} strokeWidth={large ? 4 : 2.5} />
                    <text x={x} y={y + (large ? 5 : 3)} textAnchor="middle" fontSize={large ? 10 : 8} fontWeight="bold" fill="#1e293b">
                      {question.position}
                    </text>
                  </g>
                );
              })}
            </svg>

            <div className="absolute flex flex-col justify-between items-start pl-4 text-xs font-bold text-white pointer-events-none" style={{ top: pitchTop, bottom: h - pitchBottom, right: 0, width: 140 }}>
              {zones.map((zone, i) => {
                const zoneCount = outcomes.filter((q, idx) => zoneForIndex(idx) === zone).length;
                const pct = inSyllabus.length > 0 ? Math.round((zoneCount / inSyllabus.length) * 100) : 0;
                return (
                  <div key={i} className="rounded-md px-2.5 py-1 font-bold text-white shadow-lg" style={{ backgroundColor: zone.color }}>
                    {zone.name}: {pct}%
                  </div>
                );
              })}
            </div>
          </div>

          <div className="mt-4 border-b border-slate-200 pb-2">
            <h3 className="text-center text-xl font-bold tracking-wider text-slate-900 uppercase">
              {selectedExam.subject} to {selectedExam.chapterTitle} - Today
            </h3>
          </div>

          <div className="mt-4 flex justify-center gap-6 text-xs text-slate-600">
            <PitchMapLegendItem fill="#ef4444" label="DOTS" count={dots} />
            <PitchMapLegendItem fill="#a855f7" label="RUNS" count={runs} />
            <PitchMapLegendItem fill="#fbbf24" label="BOUNDARIES" count={boundaries} />
            <PitchMapLegendItem fill="#f1f5f9" label="WICKETS" count={wickets} />
          </div>

          <p className="mt-2 text-center text-xs text-slate-500">{selectedExam.subject} · {selectedExam.chapterTitle} · {outcomes.length} questions · Hover a ball to see its question and result.</p>
        </>
      )}
    </div>
  );
}

function PitchMapLegendItem({ fill, label, count }: { fill: string; label: string; count: number }) {
  return (
    <div className="flex flex-col items-center gap-1">
      <div className={`w-3 h-3 rounded-full border border-slate-300`} style={{ backgroundColor: fill }} />
      <span className="font-medium">{label}: {count}</span>
    </div>
  );
}

function OutcomeCount({ label, count, className }: { label: string; count: number; className: string }) {
  return <span className={`rounded-full px-2.5 py-1 font-medium ${className}`}>{label}: {count}</span>;
}

function Legend({ series }: { series: Series[] }) {
  return (
    <div className="mt-2 flex flex-wrap gap-x-3 gap-y-1 text-xs text-slate-600">
      {series.map((item, index) => <span key={item.passageId} className="inline-flex items-center gap-1"><span className="inline-block h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color(index) }} />{item.chapterTitle}</span>)}
    </div>
  );
}

function LegendFromItems({ items }: { items: Item[] }) {
  return (
    <div className="flex flex-wrap justify-center gap-x-3 gap-y-1 px-2 text-xs text-slate-600">
      {items.map((item, index) => <span key={`${item.label}-${index}`} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: color(index) }} />{item.label}</span>)}
    </div>
  );
}

function PitchLegend() {
  return (
    <div className="mt-2 flex flex-wrap justify-center gap-x-4 gap-y-1 text-xs text-slate-600">
      {[["#fff", "White · unattempted / zero"], ["#22c55e", "Green · full score"], ["#ef4444", "Red · >50% to <100%"], ["#3b82f6", "Blue · >0% to 50%"], ["#facc15", "Short pitch · out of syllabus"]].map(([shade, label]) => (
        <span key={label} className="inline-flex items-center gap-1"><span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: shade }} />{label}</span>
      ))}
    </div>
  );
}
