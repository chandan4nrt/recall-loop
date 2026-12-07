"use client";
import { useCallback, useEffect, useState } from "react";
import { api, post, pct } from "@/lib/client";
import { Btn, ErrorNote } from "./ui";

type LadderItem = { level: number; label: string; unlocked: boolean; costPct: number; canUnlockNow: boolean };
type State = { maxLevel: number; totalPenaltyPct: number; marksFraction: number; ladder: LadderItem[]; unlocked: Record<string, Content | null> };
type Content = { kind: string; cues?: { nodeKey: string; title: string; keywords: string[] }[]; svg?: string; imageDataUrl?: string | null; explanation?: string };

export default function HintLadder({
  passageId,
  sessionId,
  mutatedQuestionId,
  questionMarks,
  disabled,
  onChange,
}: {
  passageId: string;
  sessionId: string;
  mutatedQuestionId?: string;
  /** Optional: shows marks as a number instead of a percentage. */
  questionMarks?: number;
  disabled?: boolean;
  onChange?: (s: { maxLevel: number; marksFraction: number }) => void;
}) {
  const [state, setState] = useState<State | null>(null);
  const [confirm, setConfirm] = useState<number | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ sessionId, passageId });
      if (mutatedQuestionId) qs.set("mutatedQuestionId", mutatedQuestionId);
      const s = await api<State>(`/api/hint?${qs}`);
      setState(s);
      onChange?.({ maxLevel: s.maxLevel, marksFraction: s.marksFraction });
    } catch (e) {
      setError((e as Error).message);
    }
  }, [sessionId, passageId, mutatedQuestionId, onChange]);

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [sessionId, passageId, mutatedQuestionId]);

  async function unlock(level: number) {
    setBusy(true);
    setError(null);
    try {
      await post("/api/hint", { passageId, sessionId, level, mutatedQuestionId });
      setConfirm(null);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const marksText = (fraction: number) => (questionMarks ? `${(questionMarks * fraction).toFixed(1)} of ${questionMarks} marks` : `${pct(fraction)} of marks`);

  if (!state) return error ? <ErrorNote message={error} /> : <p className="text-sm text-slate-500">Loading hints…</p>;

  const next = state.ladder.find((l) => l.canUnlockNow);
  const afterFraction = next ? Math.max(0.2, state.marksFraction - next.costPct / 100) : state.marksFraction;

  return (
    <div className="space-y-3">
      <div>
        <div className="flex items-baseline justify-between text-sm">
          <span className="font-medium">You can still earn {marksText(state.marksFraction)}</span>
          <span className="text-slate-500">{state.totalPenaltyPct}% used on hints</span>
        </div>
        <div className="mt-1 h-2 overflow-hidden rounded-full bg-desk" role="progressbar" aria-valuenow={Math.round(state.marksFraction * 100)} aria-valuemin={0} aria-valuemax={100} aria-label="Marks still available">
          <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${state.marksFraction * 100}%` }} />
        </div>
      </div>

      <ol className="space-y-2">
        {state.ladder.map((l) => {
          const content = state.unlocked[String(l.level)];
          return (
            <li key={l.level} className="rounded-md border border-line p-3">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm font-medium">
                  Hint {l.level}: {l.label}
                </span>
                {l.unlocked ? (
                  <span className="text-xs text-accent-deep">Unlocked</span>
                ) : l.canUnlockNow ? (
                  confirm === l.level ? null : (
                    <Btn variant="warn" disabled={disabled || busy} onClick={() => setConfirm(l.level)}>
                      Show (−{l.costPct}%)
                    </Btn>
                  )
                ) : (
                  <span className="text-xs text-slate-500">Open hint {l.level - 1} first</span>
                )}
              </div>

              {confirm === l.level && (
                <div className="mt-2 rounded-md bg-amber-50 p-3 text-sm">
                  <p>
                    This hint costs {l.costPct}% of the marks. You would keep {marksText(afterFraction)}.
                  </p>
                  <div className="mt-2 flex gap-2">
                    <Btn variant="warn" disabled={busy} onClick={() => unlock(l.level)}>
                      {busy ? "Opening…" : "Reveal hint"}
                    </Btn>
                    <Btn variant="ghost" onClick={() => setConfirm(null)}>
                      Not yet
                    </Btn>
                  </div>
                </div>
              )}

              {l.unlocked && content && <HintContent content={content} />}
            </li>
          );
        })}
      </ol>
      <ErrorNote message={error} />
    </div>
  );
}

function HintContent({ content }: { content: Content }) {
  return (
    <div className="mt-3 space-y-3 text-sm">
      {content.cues && (
        <ul className="space-y-1">
          {content.cues.map((c) => (
            <li key={c.nodeKey}>
              <span className="font-medium">{c.title}</span>
              {c.keywords.length > 0 && <span className="text-slate-600">: {c.keywords.join(", ")}</span>}
            </li>
          ))}
        </ul>
      )}
      {content.imageDataUrl && content.imageDataUrl.startsWith("data:image/") && (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={content.imageDataUrl} alt="Figure from your notes" className="max-h-72 rounded-md border border-line" />
      )}
      {content.svg && <div className="overflow-x-auto rounded-md border border-line bg-white p-2" dangerouslySetInnerHTML={{ __html: content.svg }} />}
      {content.explanation && <p className="text-slate-700">{content.explanation}</p>}
    </div>
  );
}
