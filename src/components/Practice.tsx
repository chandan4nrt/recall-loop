"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, pct, post, uuid, type PassageSummary } from "@/lib/client";
import AnswerBox, { type AnswerMode } from "./AnswerBox";
import ChallengeBox from "./ChallengeBox";
import { PronounceButtons } from "./Pronounce";
import HintLadder from "./HintLadder";
import { Btn, Busy, Card, Empty, ErrorNote, inputCls, Pill } from "./ui";

type Q = { id: string; cycleNumber: number; mutationType: string; promptText: string; dueAt: string; isDue: boolean; calibrationFlag: boolean; lastScore: number | null; attempts: number };
type Graded = {
  reviewEventId: string;
  score: number;
  marksFraction: number;
  awardedScore: number;
  matchedCheckpoints: string[];
  missedCheckpoints: string[];
  missedIdeas: string[];
  weight: number;
  comprehensive: boolean;
  confidenceRestored: boolean;
  feedback: string;
  nextReviewInDays: number;
  cycleCompleted: boolean;
  nextCycle: number;
  masteryReady: boolean;
};

const CYCLE_NAMES = ["", "Seed validation", "Scenario inversion", "Cross-concept synthesis", "Peer-error critique"];

export default function Practice({ passage, onChanged }: { passage: PassageSummary; onChanged: () => void }) {
  const [questions, setQuestions] = useState<Q[]>([]);
  const [cycle, setCycle] = useState(passage.currentCycle);
  const [openId, setOpenId] = useState<string | null>(null);
  const [answer, setAnswer] = useState("");
  const [mode, setMode] = useState<AnswerMode>("typed");
  const [sessionId, setSessionId] = useState("");
  const [graded, setGraded] = useState<Graded | null>(null);
  const [busy, setBusy] = useState<"grade" | "cycle" | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const opened = useRef(Date.now());

  const load = useCallback(async () => {
    try {
      const r = await api<{ currentCycle: number; questions: Q[] }>(`/api/practice?passageId=${passage.id}`);
      setQuestions(r.questions);
      setCycle(r.currentCycle);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [passage.id]);

  useEffect(() => {
    void load();
  }, [load]);

  function open(id: string) {
    setOpenId(id);
    setAnswer("");
    setMode("typed");
    setGraded(null);
    setError(null);
    setSessionId(uuid());
    opened.current = Date.now();
  }

  async function submit() {
    if (!openId) return;
    setBusy("grade");
    setError(null);
    try {
      const r = await post<Graded>("/api/answer", { mutatedQuestionId: openId, answerText: answer, answerMode: mode, latencyMs: Date.now() - opened.current, hintSessionId: sessionId });
      setGraded(r);
      await load();
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function generateCycle() {
    setBusy("cycle");
    setError(null);
    setNotice(null);
    try {
      const r = await post<{ mutatedQuestions: unknown[]; warnings: string[] }>("/api/cycle", { passageId: passage.id });
      setNotice(`${r.mutatedQuestions.length} new questions for cycle ${cycle}. ${r.warnings.join(" ")}`);
      await load();
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  const current = questions.find((q) => q.id === openId) ?? null;
  const haveForCycle = questions.some((q) => q.cycleNumber === cycle);

  return (
    <>
      <Card
        title={`Cycle ${cycle} of 4: ${CYCLE_NAMES[cycle]}`}
        action={
          !haveForCycle ? (
            <Btn onClick={generateCycle} disabled={busy !== null}>
              {busy === "cycle" ? "Writing questions…" : `Generate cycle ${cycle} questions`}
            </Btn>
          ) : undefined
        }
      >
        <p className="text-sm text-slate-600">Answer every question in a cycle with at least 60% to move to the next one. Hints cost marks, so try without them first.</p>
        {notice && <p className="mt-2 text-sm text-accent-deep">{notice}</p>}
        <div className="mt-3">
          <ErrorNote message={openId ? null : error} />
        </div>
      </Card>

      {questions.length === 0 ? (
        <Empty>No practice questions yet. Write and pass your own questions first, then they appear here.</Empty>
      ) : (
        <Card title="Questions">
          <ul className="divide-y divide-line">
            {questions.map((q) => (
              <li key={q.id} className="flex items-start justify-between gap-3 py-3">
                <div className="min-w-0">
                  <div className="mb-1 flex flex-wrap gap-2">
                    <Pill>Cycle {q.cycleNumber}</Pill>
                    <Pill>{q.mutationType.replace(/_/g, " ")}</Pill>
                    {q.calibrationFlag && <Pill tone="warn">Checks a blind spot</Pill>}
                    {q.lastScore !== null && <Pill tone={q.lastScore >= 0.6 ? "good" : "warn"}>Last: {pct(q.lastScore)}</Pill>}
                    <Pill tone={q.isDue ? "good" : "neutral"}>{q.isDue ? "Due now" : `Due ${new Date(q.dueAt).toLocaleDateString()}`}</Pill>
                  </div>
                  <p className="text-sm">{q.promptText}</p>
                </div>
                <Btn variant={openId === q.id ? "primary" : "ghost"} onClick={() => open(q.id)}>
                  {q.attempts ? "Try again" : "Answer"}
                </Btn>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {current && (
        <Card title="Your answer">
          <p className="mb-1 text-[15px] font-medium">{current.promptText}</p>
          <div className="mb-3"><PronounceButtons text={current.promptText} compact /></div>
          <AnswerBox value={answer} onChange={setAnswer} onModeChange={setMode} disabled={Boolean(graded)} />
          <div className="mt-3 space-y-2">
            <ErrorNote message={error} />
            {busy === "grade" && <Busy label="Checking your answer against the passage…" />}
            {!graded ? (
              <Btn onClick={submit} disabled={!answer.trim() || busy !== null}>
                Submit answer
              </Btn>
            ) : (
              <Result g={graded} onGenerate={generateCycle} busy={busy === "cycle"} />
            )}
          </div>

          {!graded && (
            <details className="mt-5">
              <summary className="cursor-pointer text-sm font-medium text-accent-deep">Stuck? Open the hint ladder</summary>
              <div className="mt-3">
                <HintLadder passageId={passage.id} sessionId={sessionId} mutatedQuestionId={current.id} />
              </div>
            </details>
          )}
          {graded && <ChallengeBox targetType="answer" targetId={graded.reviewEventId} onResolved={load} />}
        </Card>
      )}
    </>
  );
}

function Result({ g, onGenerate, busy }: { g: Graded; onGenerate: () => void; busy: boolean }) {
  return (
    <div className="space-y-2 text-sm">
      <p className="flex flex-wrap items-center gap-2">
        <Pill tone={g.awardedScore >= 0.6 ? "good" : "warn"}>Score {pct(g.awardedScore)}</Pill>
        {g.marksFraction < 1 && <span className="text-slate-600">Answer quality {pct(g.score)}, marks kept after hints {pct(g.marksFraction)}</span>}
      </p>
      <p>{g.feedback}</p>
      {g.matchedCheckpoints.length > 0 && <p className="text-accent-deep">You covered: {g.matchedCheckpoints.join("; ")}</p>}
      {g.missedCheckpoints.length > 0 && <p className="text-amber-900">Still missing: {g.missedCheckpoints.join("; ")}</p>}
      {g.missedIdeas.length > 0 && <p className="text-amber-900">Points you did not cover: <span className="font-medium">{g.missedIdeas.join(", ")}</span></p>}
      {g.comprehensive && <p><Pill tone="good">This question covers a whole paragraph</Pill> It counts three times as much toward your mastery.</p>}
      {g.confidenceRestored && <p className="rounded-md bg-accent-soft p-2 text-accent-deep">Your confidence on this chapter is restored.</p>}
      <p className="text-slate-600">Next review in {g.nextReviewInDays} day{g.nextReviewInDays === 1 ? "" : "s"}.</p>
      {g.masteryReady ? (
        <p className="rounded-md bg-accent-soft p-3 text-accent-deep">All four cycles done for this passage. Rebuild it from memory to confirm.</p>
      ) : (
        g.cycleCompleted && (
          <div className="rounded-md bg-accent-soft p-3 text-accent-deep">
            <p>Cycle complete. Cycle {g.nextCycle} is next.</p>
            <Btn className="mt-2" onClick={onGenerate} disabled={busy}>
              {busy ? "Writing questions…" : `Generate cycle ${g.nextCycle} questions`}
            </Btn>
          </div>
        )
      )}
    </div>
  );
}
