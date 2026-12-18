"use client";
import { useMemo, useState } from "react";
import { Card, Empty, Pill } from "./ui";

type Confidence = "low" | "medium" | "high";
type ExamResult = {
  id: string;
  title: string;
  passageId: string;
  kind: string;
  chapterTitle: string;
  subject: string;
  completedAt: string;
  questions: { id: string; questionId: string; position: number; score: number | null; marks: number; attempted: boolean; outOfSyllabus: boolean; confidence: Confidence; missedIdeas: string[] }[];
};
type AttemptPoint = { examId: string; at: string; attemptNo: number; marksPct: number; marksAwarded: number; maxMarks: number; confidence: Confidence; confidencePct: number; missedIdeas: string[] };
type QuestionGap = { questionId: string; position: number; attempts: AttemptPoint[]; latest: AttemptPoint; previous: AttemptPoint; deltaMarks: number; deltaConfidence: number; status: string; suggestion: string };
type ExamGroup = { key: string; title: string; chapterTitle: string; subject: string; attempts: ExamResult[] };

const CONFIDENCE_VALUE: Record<Confidence, number> = { low: 33, medium: 66, high: 100 };
const CONFIDENCE_LABEL: Record<Confidence, string> = { low: "Not sure", medium: "Fairly sure", high: "Very sure" };
const MARKS_COLOR = "#0f766e";
const CONFIDENCE_COLOR = "#d97706";

function groupExams(exams: ExamResult[]): ExamGroup[] {
  const groups = new Map<string, ExamResult[]>();
  for (const exam of exams) {
    const key = `${exam.passageId}\u0000${exam.kind}\u0000${exam.title}`;
    groups.set(key, [...(groups.get(key) ?? []), exam]);
  }
  return [...groups.entries()]
    .filter(([, attempts]) => attempts.length > 1)
    .map(([key, attempts]) => {
      const sorted = [...attempts].sort((a, b) => a.completedAt.localeCompare(b.completedAt));
      return { key, title: sorted[0].title, chapterTitle: sorted[0].chapterTitle, subject: sorted[0].subject, attempts: sorted };
    })
    .sort((a, b) => b.attempts[b.attempts.length - 1].completedAt.localeCompare(a.attempts[a.attempts.length - 1].completedAt));
}

function buildQuestions(group: ExamGroup): QuestionGap[] {
  const byQuestion = new Map<string, { questionId: string; position: number; entries: AttemptPoint[] }>();
  group.attempts.forEach((exam, attemptIndex) => {
    for (const q of exam.questions) {
      const entry = byQuestion.get(q.questionId) ?? { questionId: q.questionId, position: q.position, entries: [] };
      const score = q.score ?? 0;
      entry.entries.push({
        examId: exam.id,
        at: exam.completedAt,
        attemptNo: attemptIndex + 1,
        marksPct: Math.round(score * 100),
        marksAwarded: Math.round(score * q.marks * 10) / 10,
        maxMarks: q.marks,
        confidence: q.confidence,
        confidencePct: CONFIDENCE_VALUE[q.confidence],
        missedIdeas: q.missedIdeas ?? [],
      });
      byQuestion.set(q.questionId, entry);
    }
  });
  return [...byQuestion.values()]
    .filter((item) => item.entries.length > 1)
    .map((item) => gapFor(item))
    .sort((a, b) => a.position - b.position || a.questionId.localeCompare(b.questionId));
}

function gapFor(item: { questionId: string; position: number; entries: AttemptPoint[] }): QuestionGap {
  const entries = [...item.entries].sort((a, b) => a.attemptNo - b.attemptNo);
  const latest = entries[entries.length - 1];
  const previous = entries[entries.length - 2];
  const deltaMarks = latest.marksPct - previous.marksPct;
  const deltaConfidence = latest.confidencePct - previous.confidencePct;
  let status = "Stable";
  let suggestion = "No revision needed. Keep this question in the next quiz to hold the gain.";
  if (latest.confidence === "high" && latest.marksPct < 60) {
    status = "Blind spot";
    suggestion = "You were very sure but lost marks. Rebuild this answer from the passage before the next quiz.";
  } else if (latest.marksPct < 60 || latest.missedIdeas.length > 0) {
    status = "Revise";
    suggestion = `Revise ${latest.missedIdeas.slice(0, 2).join(" and ") || "the ideas in this question"}, then answer it again from memory.`;
  } else if (deltaMarks < -5) {
    status = "Regressed";
    suggestion = "Your marks fell since the last attempt. Check the rubric and rewrite the answer.";
  } else if (deltaConfidence < -20) {
    status = "Unsure";
    suggestion = "Your confidence fell. Review the explanation before the next attempt.";
  } else if (deltaMarks > 5) {
    status = "Improved";
    suggestion = "Good gain. Keep this question in the next quiz to make it stick.";
  }
  return { questionId: item.questionId, position: item.position, attempts: entries, latest, previous, deltaMarks, deltaConfidence, status, suggestion };
}

function tone(status: string) {
  if (status === "Revise" || status === "Blind spot" || status === "Regressed") return "bad" as const;
  if (status === "Unsure") return "warn" as const;
  if (status === "Improved") return "good" as const;
  return "neutral" as const;
}

function Chart({ question }: { question: QuestionGap | null }) {
  const w = 720;
  const h = 230;
  const left = 44;
  const right = 16;
  const top = 18;
  const bottom = 40;
  const plotW = w - left - right;
  const plotH = h - top - bottom;
  const x = (i: number, count: number) => left + (count === 1 ? plotW / 2 : (i / (count - 1)) * plotW);
  const y = (value: number) => top + plotH - (value / 100) * plotH;
  const path = (pick: (point: AttemptPoint) => number) => question?.attempts.map((point, i) => `${i === 0 ? "M" : "L"}${x(i, question.attempts.length).toFixed(1)} ${y(pick(point)).toFixed(1)}`).join(" ") ?? "";
  return (
    <svg viewBox={`0 0 ${w} ${h}`} className="w-full" role="img" aria-label={question ? `Question ${question.position}: marks and confidence across ${question.attempts.length} attempts` : "No repeated question attempts yet"}>
      {[0, 25, 50, 75, 100].map((value) => (
        <g key={value}>
          <line x1={left} y1={y(value)} x2={w - right} y2={y(value)} stroke="#e2e8f0" strokeWidth="1" />
          <text x={left - 8} y={y(value) + 4} textAnchor="end" fontSize="10" fill="#64748b">{value}</text>
        </g>
      ))}
      {question ? (
        <>
          <path d={path((point) => point.marksPct)} fill="none" stroke={MARKS_COLOR} strokeWidth="3" strokeLinecap="round" strokeLinejoin="round" />
          <path d={path((point) => point.confidencePct)} fill="none" stroke={CONFIDENCE_COLOR} strokeWidth="2.5" strokeDasharray="6 4" strokeLinecap="round" strokeLinejoin="round" />
          {question.attempts.map((point, i) => (
            <g key={`${point.examId}-${point.attemptNo}`}>
              <circle cx={x(i, question.attempts.length)} cy={y(point.marksPct)} r="4" fill={MARKS_COLOR} />
              <circle cx={x(i, question.attempts.length)} cy={y(point.confidencePct)} r="3.5" fill={CONFIDENCE_COLOR} />
              <text x={x(i, question.attempts.length)} y={h - 18} textAnchor="middle" fontSize="11" fill="#334155">A{point.attemptNo}</text>
              <text x={x(i, question.attempts.length)} y={h - 5} textAnchor="middle" fontSize="9" fill="#94a3b8">{new Date(point.at).toLocaleDateString()}</text>
            </g>
          ))}
        </>
      ) : (
        <text x={w / 2} y={h / 2} textAnchor="middle" fontSize="13" fill="#64748b">Attempt the same exam again to compare marks and confidence.</text>
      )}
    </svg>
  );
}

function delta(value: number, unit: string) {
  if (value === 0) return `0 ${unit}`;
  return `${value > 0 ? "+" : ""}${Math.round(value)} ${unit}`;
}

export default function GapAnalysis({ exams = [] }: { exams?: ExamResult[] }) {
  const groups = useMemo(() => groupExams(exams), [exams]);
  const [selectedGroup, setSelectedGroup] = useState("");
  const group = groups.find((item) => item.key === selectedGroup) ?? groups[0] ?? null;
  const questions = useMemo(() => (group ? buildQuestions(group) : []), [group]);
  const [selectedQuestion, setSelectedQuestion] = useState("");
  const active = questions.find((item) => item.questionId === selectedQuestion) ?? questions[0] ?? null;
  const weakAreas = useMemo(() => {
    const counts = new Map<string, number>();
    for (const question of questions) {
      if (question.latest.marksPct >= 60 && question.latest.missedIdeas.length === 0) continue;
      const ideas = question.latest.missedIdeas.length ? question.latest.missedIdeas : [`Question ${question.position}`];
      for (const idea of ideas) counts.set(idea, (counts.get(idea) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6);
  }, [questions]);

  return (
    <Card title="Gap analysis" action={groups.length > 1 ? (
      <select className="rounded-md border border-line bg-white px-2 py-1 text-sm" value={group?.key ?? ""} onChange={(e) => setSelectedGroup(e.target.value)}>
        {groups.map((item) => <option key={item.key} value={item.key}>{item.chapterTitle} · {item.title}</option>)}
      </select>
    ) : undefined}>
      {!group ? (
        <>
          <Chart question={null} />
          <p className="mt-2 text-sm text-slate-600">Finish the same exam more than once to see question-wise gaps in marks and confidence.</p>
        </>
      ) : (
        <>
          <p className="mb-3 text-sm text-slate-600">
            {group.attempts.length} attempts of “{group.title}”. Pick a question to see how marks and confidence changed. Older answers without a rating are shown as fairly sure.
          </p>
          <div className="mb-3 flex flex-wrap gap-2">
            {questions.length ? questions.map((question) => (
              <button
                key={question.questionId}
                type="button"
                onClick={() => setSelectedQuestion(question.questionId)}
                className={`rounded-full border px-3 py-1 text-xs font-medium ${active?.questionId === question.questionId ? "border-accent bg-accent-soft text-accent-deep" : "border-line bg-white text-slate-600 hover:bg-desk"}`}
              >
                Q{question.position}
              </button>
            )) : <Empty>No question was repeated across these attempts.</Empty>}
          </div>
          <Chart question={active} />
          <div className="mt-2 flex flex-wrap gap-4 text-xs text-slate-600">
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-5" style={{ backgroundColor: MARKS_COLOR }} /> Marks %</span>
            <span className="flex items-center gap-1.5"><span className="h-0.5 w-5 border-t-2 border-dashed" style={{ borderColor: CONFIDENCE_COLOR }} /> Confidence</span>
          </div>
          <div className="mt-5 overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-xs uppercase tracking-wide text-slate-500">
                <tr><th className="py-2 pr-3">Question</th><th className="py-2 pr-3">Latest marks</th><th className="py-2 pr-3">Mark gap</th><th className="py-2 pr-3">Confidence</th><th className="py-2 pr-3">Confidence gap</th><th className="py-2 pr-3">Status</th><th className="py-2">What to do</th></tr>
              </thead>
              <tbody className="divide-y divide-line">
                {questions.map((question) => (
                  <tr key={question.questionId} className="align-top">
                    <td className="py-2 pr-3 font-medium">Q{question.position}</td>
                    <td className="py-2 pr-3">{question.latest.marksAwarded}/{question.latest.maxMarks} ({question.latest.marksPct}%)</td>
                    <td className="py-2 pr-3">{delta(question.deltaMarks, "pts")}</td>
                    <td className="py-2 pr-3">{CONFIDENCE_LABEL[question.latest.confidence]}</td>
                    <td className="py-2 pr-3">{delta(question.deltaConfidence, "pts")}</td>
                    <td className="py-2 pr-3"><Pill tone={tone(question.status)}>{question.status}</Pill></td>
                    <td className="py-2 text-slate-600">{question.suggestion}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="mt-5 rounded-md border border-line bg-desk p-3">
            <p className="text-sm font-medium">Weak areas to revise</p>
            {weakAreas.length ? (
              <div className="mt-2 flex flex-wrap gap-2">
                {weakAreas.map(([idea, count]) => <Pill key={idea} tone="warn">{idea}{count > 1 ? ` · ${count} questions` : ""}</Pill>)}
              </div>
            ) : <p className="mt-1 text-sm text-slate-600">No repeated weak ideas. Keep attempting the same exam to build a trend.</p>}
          </div>
        </>
      )}
    </Card>
  );
}
