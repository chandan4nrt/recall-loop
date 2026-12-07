"use client";
import { useEffect, useRef, useState } from "react";
import { api, pct, post, type Evaluation, type Metrics, type Mutated, type PassageSummary } from "@/lib/client";
import ChallengeBox from "./ChallengeBox";
import { Btn, Busy, Card, ErrorNote, inputCls, Pill, metricTone } from "./ui";

type EvalX = Evaluation & { weight?: number; comprehensive?: boolean };
type Draft = { text: string; confidence: "low" | "medium" | "high"; hook: string; box: [string, string, string] };
type Result = {
  status: "needs_revision" | "validated";
  evaluations: EvalX[];
  missingNodePrompts: { nodeKey: string; title: string; prompt: string }[];
  quality: { criticalCoverage: number; stuckRatio: number };
  stemChips: string[];
  mutatedQuestions: Mutated[];
  masteryMetrics: Metrics | null;
  warnings: string[];
  paragraphCoverage: { paragraphId: string; idx: number; covered: string[]; missed: string[]; comprehensiveQuestionId: string | null }[];
};

const blank = (): Draft => ({ text: "", confidence: "medium", hook: "", box: ["", "", ""] });

export default function Authoring({ passage, onChanged }: { passage: PassageSummary; onChanged: () => void }) {
  const [text, setText] = useState<string>("");
  const [drafts, setDrafts] = useState<Draft[]>([blank()]);
  const [active, setActive] = useState(0);
  const [chips, setChips] = useState<string[]>([]);
  const [delayed, setDelayed] = useState(false);
  const [pause, setPause] = useState(30);
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const [hidden, setHidden] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const started = useRef(Date.now());
  const rounds = useRef(0);

  useEffect(() => {
    api<{ passage: { rawText: string } }>(`/api/passages/${passage.id}`).then((r) => setText(r.passage.rawText)).catch((e) => setError((e as Error).message));
    api<{ stemChips: string[] }>("/api/stems").then((r) => setChips(r.stemChips)).catch(() => undefined);
  }, [passage.id]);

  // Delayed authoring: read, wait, then the text is hidden and questions come from memory.
  useEffect(() => {
    if (secondsLeft === null) return;
    if (secondsLeft <= 0) {
      setHidden(true);
      setSecondsLeft(null);
      return;
    }
    const t = setTimeout(() => setSecondsLeft((s) => (s === null ? null : s - 1)), 1000);
    return () => clearTimeout(t);
  }, [secondsLeft]);

  function toggleDelayed(on: boolean) {
    setDelayed(on);
    setHidden(false);
    setSecondsLeft(null);
  }

  const update = (i: number, patch: Partial<Draft>) => setDrafts((d) => d.map((x, j) => (j === i ? { ...x, ...patch } : x)));

  function applyChip(chip: string) {
    const cur = drafts[active]?.text ?? "";
    update(active, { text: cur.trim() ? `${cur.trim()} ${chip}` : chip });
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const questions = drafts
        .filter((d) => d.text.trim().length >= 8)
        .map((d) => ({
          text: d.text.trim(),
          confidence: d.confidence,
          anchorHook: d.hook.trim() || undefined,
          visualSkeleton: d.box.every((b) => b.trim()) ? d.box.map((b) => b.trim()).join(" -> ") : undefined,
        }));
      const r = await post<Result>("/api/evaluate", {
        passageId: passage.id,
        questions,
        delayedMode: delayed,
        session: { latencyMs: Date.now() - started.current, revisions: rounds.current, hintsUsed: 0 },
      });
      rounds.current += 1;
      setResult(r);
      setChips(r.stemChips);
      if (r.status === "validated") onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const ready = drafts.some((d) => d.text.trim().length >= 8);

  return (
    <>
      <Card
        title="Read the passage"
        action={
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={delayed} onChange={(e) => toggleDelayed(e.target.checked)} />
            Write from memory
          </label>
        }
      >
        {delayed && !hidden && (
          <div className="mb-3 flex flex-wrap items-center gap-3 rounded-md bg-desk p-3 text-sm">
            <label className="flex items-center gap-2">
              Read for
              <input type="number" min={10} max={600} value={pause} onChange={(e) => setPause(Number(e.target.value))} className="w-20 rounded-md border border-line px-2 py-1" disabled={secondsLeft !== null} />
              seconds
            </label>
            {secondsLeft === null ? (
              <Btn onClick={() => setSecondsLeft(pause)}>Start reading</Btn>
            ) : (
              <>
                <span role="timer" aria-live="off" className="font-medium">
                  {secondsLeft}s left
                </span>
                <Btn variant="ghost" onClick={() => setSecondsLeft(0)}>
                  Hide now
                </Btn>
              </>
            )}
          </div>
        )}
        {hidden ? (
          <p className="rounded-md border border-dashed border-line bg-desk px-4 py-6 text-center text-sm text-slate-600">
            The passage is hidden. Write what you remember as questions below.{" "}
            <button onClick={() => { setHidden(false); setSecondsLeft(null); }} className="text-accent underline underline-offset-2">
              Show it again
            </button>
          </p>
        ) : (
          <article className="max-w-prose whitespace-pre-wrap text-[15px] leading-7">{text || "Loading…"}</article>
        )}
      </Card>

      <Card title="Your questions">
        {chips.length > 0 && (
          <div className="mb-4">
            <p className="mb-1.5 text-sm text-slate-600">Need a start? Tap a stem to add it to the question you are editing.</p>
            <div className="flex flex-wrap gap-2">
              {chips.map((c) => (
                <button key={c} onClick={() => applyChip(c)} className="rounded-full border border-accent/40 bg-accent-soft px-3 py-1 text-sm text-accent-deep hover:bg-accent-soft/60">
                  {c}
                </button>
              ))}
            </div>
          </div>
        )}

        <div className="space-y-4">
          {drafts.map((d, i) => (
            <fieldset key={i} className={`rounded-md border p-3 ${active === i ? "border-accent" : "border-line"}`} onFocus={() => setActive(i)}>
              <legend className="px-1 text-sm font-medium">Question {i + 1}</legend>
              <textarea className={inputCls} rows={2} maxLength={500} value={d.text} onChange={(e) => update(i, { text: e.target.value })} aria-label={`Question ${i + 1}`} placeholder="Write a question you could not answer by copying a sentence." />
              <div className="mt-2 flex flex-wrap items-center gap-4 text-sm">
                <label className="flex items-center gap-2">
                  How sure are you that you can answer it?
                  <select value={d.confidence} onChange={(e) => update(i, { confidence: e.target.value as Draft["confidence"] })} className="rounded-md border border-line px-2 py-1">
                    <option value="low">Not sure</option>
                    <option value="medium">Fairly sure</option>
                    <option value="high">Very sure</option>
                  </select>
                </label>
              </div>
              <details className="mt-2 text-sm">
                <summary className="cursor-pointer text-slate-600">Add a memory hook (optional)</summary>
                <div className="mt-2 space-y-2">
                  <input className={inputCls} placeholder="Your own breadcrumb, a few words only you would get" maxLength={80} value={d.hook} onChange={(e) => update(i, { hook: e.target.value })} aria-label="Breadcrumb" />
                  <div className="flex items-center gap-2" role="group" aria-label="Three-box flow">
                    {d.box.map((b, k) => (
                      <span key={k} className="flex items-center gap-2">
                        <input className={inputCls} placeholder={["First", "Then", "So"][k]} value={b} maxLength={30} onChange={(e) => update(i, { box: d.box.map((x, j) => (j === k ? e.target.value : x)) as Draft["box"] })} />
                        {k < 2 && <span aria-hidden>→</span>}
                      </span>
                    ))}
                  </div>
                </div>
              </details>
            </fieldset>
          ))}
        </div>

        <div className="mt-4 space-y-2">
          <ErrorNote message={error} />
          {busy && <Busy label="Checking your questions against the passage and earlier chapters…" />}
          <div className="flex flex-wrap gap-2">
            {drafts.length < 5 && (
              <Btn variant="ghost" onClick={() => { setDrafts((d) => [...d, blank()]); setActive(drafts.length); }}>
                Add another question
              </Btn>
            )}
            <Btn onClick={submit} disabled={!ready || busy}>
              Check my questions
            </Btn>
          </div>
        </div>
      </Card>

      {result && <Feedback result={result} />}
    </>
  );
}

function Feedback({ result }: { result: Result }) {
  const ok = result.status === "validated";
  return (
    <Card title={ok ? "Your questions work. Practice questions are ready." : "Almost. Revise and check again."}>
      <ul className="space-y-3">
        {result.evaluations.map((e) => (
          <li key={e.id} className="rounded-md border border-line p-3 text-sm">
            <p className="font-medium">{e.text}</p>
            <div className="mt-1.5 flex flex-wrap gap-2">
              <Pill tone={e.bloomRank >= 4 ? "good" : "neutral"}>{e.bloomLevel}</Pill>
              <Pill tone={e.validated ? "good" : "warn"}>{e.validated ? "Accepted" : "Needs work"}</Pill>
              {e.comprehensive && <Pill tone="good">Covers a whole paragraph (counts 3×)</Pill>}
              {e.stuck.isStuck && <Pill tone="warn">{e.stuck.type.replace(/_/g, " ")}</Pill>}
              {e.highConfidenceBlindSpot && <Pill tone="bad">You were very sure, but this one needs a second look</Pill>}
            </div>
            {e.microScaffoldNudge && <p className="mt-2 text-slate-700">Try this: {e.microScaffoldNudge}</p>}
            {!e.validated && e.stuck.explanation && <p className="mt-1 text-slate-600">{e.stuck.explanation}</p>}
            <ChallengeBox targetType="evaluation" targetId={e.id} />
          </li>
        ))}
      </ul>

      {result.paragraphCoverage && result.paragraphCoverage.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1 font-semibold">Coverage by paragraph</h3>
          <ul className="space-y-1 text-sm">
            {result.paragraphCoverage.map((c) => (
              <li key={c.paragraphId}>
                <span className="font-medium">Paragraph {c.idx + 1}:</span>{" "}
                {c.comprehensiveQuestionId ? <span className="text-accent-deep">one question covers all {c.covered.length} points, the strongest kind. </span> : <span>{c.covered.length} of {c.covered.length + c.missed.length} points covered. </span>}
                {c.missed.length > 0 && <span className="text-amber-900">Missed: {c.missed.join(", ")}.</span>}
              </li>
            ))}
          </ul>
          <p className="mt-1 text-xs text-slate-500">A single question that covers every point of a paragraph counts the most.</p>
        </div>
      )}

      {result.missingNodePrompts.length > 0 && (
        <div className="mt-4">
          <h3 className="mb-1 font-semibold">Ideas no question covers yet</h3>
          <ul className="list-disc space-y-1 pl-5 text-sm">
            {result.missingNodePrompts.map((m) => (
              <li key={m.nodeKey}>
                <span className="font-medium">{m.title}:</span> {m.prompt}
              </li>
            ))}
          </ul>
        </div>
      )}

      {!ok && <p className="mt-3 text-sm text-slate-600">Critical ideas covered: {pct(result.quality.criticalCoverage)}. Cover more of them, or fix the flagged questions, then check again.</p>}

      {ok && result.masteryMetrics && (
        <p className="mt-4 flex flex-wrap items-center gap-2 text-sm">
          <Pill tone="good">Mastery {Math.round(result.masteryMetrics.composite)}</Pill>
          <Pill tone={metricTone(result.masteryMetrics.clbsState)}>Load: {result.masteryMetrics.clbsState}</Pill>
          <span className="text-slate-600">{result.mutatedQuestions.length} practice questions scheduled. Open Practice to start.</span>
        </p>
      )}
      {result.warnings.map((w) => (
        <p key={w} className="mt-2 text-sm text-amber-800">
          {w}
        </p>
      ))}
    </Card>
  );
}
