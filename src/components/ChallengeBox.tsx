"use client";
import { useState } from "react";
import { post, pct } from "@/lib/client";
import { Btn, ErrorNote, inputCls, Pill } from "./ui";

type Verdict = { verdict: "upheld" | "overturned" | "partial"; revisedScore: number; originalScore: number; rationale: string; evidenceQuote: string; evidenceVerified: boolean };

export default function ChallengeBox({ targetType, targetId, onResolved }: { targetType: "evaluation" | "answer" | "reconstruction"; targetId: string; onResolved?: () => void }) {
  const [open, setOpen] = useState(false);
  const [defense, setDefense] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Verdict | null>(null);

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const r = await post<Verdict>("/api/challenge", { targetType, targetId, defense });
      setResult(r);
      if (r.verdict !== "upheld") onResolved?.();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (result) {
    return (
      <div className="mt-3 rounded-md border border-line bg-desk p-3 text-sm">
        <p className="mb-1 flex items-center gap-2">
          <Pill tone={result.verdict === "upheld" ? "neutral" : "good"}>{result.verdict === "upheld" ? "Original result stands" : result.verdict === "overturned" ? "Result changed" : "Partly changed"}</Pill>
          <span className="text-slate-600">
            {pct(result.originalScore)} → {pct(result.revisedScore)}
          </span>
        </p>
        <p>{result.rationale}</p>
        {result.evidenceQuote && (
          <p className="mt-2 text-slate-600">
            From the passage{result.evidenceVerified ? "" : " (could not be matched exactly)"}: <em>{result.evidenceQuote}</em>
          </p>
        )}
      </div>
    );
  }

  if (!open) {
    return (
      <button onClick={() => setOpen(true)} className="mt-2 text-sm text-accent underline underline-offset-2">
        Disagree? Dispute this result
      </button>
    );
  }

  return (
    <div className="mt-3 space-y-2 rounded-md border border-line bg-desk p-3">
      <label className="block text-sm font-medium" htmlFor={`def-${targetId}`}>
        Explain why you think this is wrong. Point to what the passage says.
      </label>
      <textarea id={`def-${targetId}`} className={inputCls} rows={3} value={defense} maxLength={1500} onChange={(e) => setDefense(e.target.value)} />
      <ErrorNote message={error} />
      <div className="flex gap-2">
        <Btn onClick={submit} disabled={busy || defense.trim().length < 20}>
          {busy ? "Re-checking against the passage…" : "Send dispute"}
        </Btn>
        <Btn variant="ghost" onClick={() => setOpen(false)}>
          Cancel
        </Btn>
      </div>
      {defense.trim().length < 20 && <p className="text-xs text-slate-500">Write at least 20 characters so the check has something to work with.</p>}
    </div>
  );
}
