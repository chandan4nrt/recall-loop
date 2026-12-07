"use client";
import { useCallback, useEffect, useState } from "react";
import { api, post, type PassageSummary, type User } from "@/lib/client";
import { FORMAT_LABEL, FORMATS, type Format } from "@/lib/grading";
import { Btn, Busy, Card, Empty, ErrorNote, inputCls, Pill } from "./ui";

type Q = {
  id: string; mine: boolean; source: string; format: Format; bloomLevel: string; difficulty: number; twist: string | null; prompt: string; options: unknown; marks: number; status: string;
  flags: number; timesAsked: number; avgScore: number | null; answer?: unknown; rubric?: string[]; explanation?: string;
};

const TWISTS = [
  ["scenario_twist", "New situation"], ["reverse_it", "Reverse it"], ["analogy", "Use an analogy"], ["real_world", "Real-world case"],
  ["explain_to_a_child", "Explain to a child"], ["spot_the_classmates_error", "Spot the classmate's error"], ["cross_chapter", "Link to another chapter"],
] as const;
const MIX_FORMATS: Format[] = ["mcq", "true_false", "fill_blank", "match_pairs", "rearrange", "title_recall", "short_answer", "long_answer", "error_spot", "scenario"];

function answerText(q: Q): string {
  if (q.answer === undefined) return "";
  if (q.format === "mcq") return String((q.options as string[])[q.answer as number]);
  if (q.format === "true_false") return q.answer ? "True" : "False";
  if (q.format === "match_pairs") return (q.answer as { left: string; right: string }[]).map((p) => `${p.left} → ${p.right}`).join("; ");
  if (q.format === "rearrange") return (q.answer as string[]).join(" → ");
  if (Array.isArray(q.answer)) return (q.answer as string[]).join(" / ");
  return String(q.answer);
}

export default function QuestionBank({ passage, user }: { passage: PassageSummary; user: User }) {
  const [qs, setQs] = useState<Q[] | null>(null);
  const [maxDifficulty, setMax] = useState(2);
  const [filterFormat, setFilterFormat] = useState("");
  const [filterStatus, setFilterStatus] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const [mix, setMix] = useState<Partial<Record<Format, number>>>({ mcq: 2, short_answer: 1 });
  const [difficulty, setDifficulty] = useState(2);
  const [showAnswer, setShowAnswer] = useState<string | null>(null);
  const [spice, setSpice] = useState<{ id: string; twist: string; format: string } | null>(null);
  const [creating, setCreating] = useState(false);

  const load = useCallback(async () => {
    try {
      const qs2 = new URLSearchParams({ passageId: passage.id });
      if (filterFormat) qs2.set("format", filterFormat);
      if (filterStatus) qs2.set("status", filterStatus);
      const r = await api<{ questions: Q[]; maxDifficulty: number }>(`/api/bank?${qs2}`);
      setQs(r.questions);
      setMax(r.maxDifficulty);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [passage.id, filterFormat, filterStatus]);
  useEffect(() => {
    void load();
  }, [load]);

  async function run(label: string, fn: () => Promise<string | void>) {
    setBusy(label);
    setError(null);
    setNotice(null);
    try {
      const msg = await fn();
      if (msg) setNotice(msg);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }
  const send = (m: string, u: string, b?: unknown) => api<unknown>(u, { method: m, headers: { "Content-Type": "application/json" }, body: b ? JSON.stringify(b) : undefined });
  const teacher = user.role === "teacher";
  const total = Object.values(mix).reduce((a, b) => a + (b ?? 0), 0);

  return (
    <>
      <Card title="Write questions for me">
        <p className="mb-3 text-sm text-slate-600">Choose how many of each kind. Multiple choice answers are double-checked. {teacher ? "Your batch is saved as drafts for you to review before the class sees it." : "New questions go straight into your own bank."}</p>
        <div className="grid grid-cols-2 gap-2 sm:grid-cols-5">
          {MIX_FORMATS.map((f) => (
            <label key={f} className="text-sm">
              <span className="mb-0.5 block text-slate-700">{FORMAT_LABEL[f]}</span>
              <input type="number" min={0} max={5} className={inputCls} value={mix[f] ?? 0} onChange={(e) => setMix({ ...mix, [f]: Math.max(0, Math.min(5, Number(e.target.value) || 0)) })} />
            </label>
          ))}
        </div>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-sm">
          <label className="flex items-center gap-2">Level
            <select className="rounded-md border border-line bg-white px-2 py-1" value={difficulty} onChange={(e) => setDifficulty(Number(e.target.value))}>
              {[1, 2, 3, 4, 5].map((d) => <option key={d} value={d} disabled={d > maxDifficulty}>{d}{d > maxDifficulty ? " (locked)" : ""}</option>)}
            </select>
          </label>
          <span className="text-slate-500">Deeper levels unlock as your own questions get deeper.</span>
        </div>
        <div className="mt-3 flex items-center gap-3">
          <Btn disabled={busy !== null || total < 1 || total > 10} onClick={() => run("gen", async () => { const r = await post<{ saved: unknown[]; skippedDuplicates: number; warnings: string[] }>("/api/bank/generate", { passageId: passage.id, mix, difficulty }); return `${r.saved.length} new question${r.saved.length === 1 ? "" : "s"} added.${r.skippedDuplicates ? ` ${r.skippedDuplicates} skipped as duplicates.` : ""} ${r.warnings.join(" ")}`; })}>
            {busy === "gen" ? "Writing questions…" : `Write ${total} question${total === 1 ? "" : "s"}`}
          </Btn>
          {total > 10 && <span className="text-sm text-red-700">Up to 10 at a time.</span>}
        </div>
      </Card>

      <Card title="Create a question" action={<Btn variant="ghost" onClick={() => setCreating(!creating)}>{creating ? "Close" : "Create by hand"}</Btn>}>
        {creating ? <CreateForm passageId={passage.id} maxDifficulty={maxDifficulty} onSaved={() => { setCreating(false); setNotice("Question added."); void load(); }} /> : <p className="text-sm text-slate-600">Write your own in any format. Very similar questions are blocked so the bank stays tidy.</p>}
      </Card>

      <Card title="Question bank">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <select className="rounded-md border border-line bg-white px-2 py-2" value={filterFormat} onChange={(e) => setFilterFormat(e.target.value)} aria-label="Format"><option value="">All formats</option>{FORMATS.map((f) => <option key={f} value={f}>{FORMAT_LABEL[f]}</option>)}</select>
          <select className="rounded-md border border-line bg-white px-2 py-2" value={filterStatus} onChange={(e) => setFilterStatus(e.target.value)} aria-label="Status"><option value="">Any status</option><option value="approved">Approved</option><option value="draft">Drafts</option><option value="retired">Retired</option></select>
          <span className="text-slate-500">{qs?.length ?? 0} questions</span>
        </div>
        {notice && <p className="mb-2 text-sm text-accent-deep">{notice}</p>}
        <ErrorNote message={error} />
        {!qs ? <Busy label="Loading…" /> : qs.length === 0 ? <Empty>No questions yet. Write a batch above.</Empty> : (
          <ul className="divide-y divide-line">
            {qs.map((q) => (
              <li key={q.id} className="py-3 text-sm">
                <div className="mb-1 flex flex-wrap gap-1.5">
                  <Pill>{FORMAT_LABEL[q.format]}</Pill><Pill>Level {q.difficulty}</Pill><Pill>{q.bloomLevel}</Pill>
                  {q.source !== "student" && <Pill tone={q.source === "teacher" ? "good" : "neutral"}>{q.source === "teacher" ? "Teacher" : "AI-written"}</Pill>}
                  {q.status !== "approved" && <Pill tone="warn">{q.status}</Pill>}
                  {q.twist && <Pill tone="good">{q.twist.replace(/_/g, " ")}</Pill>}
                  {q.flags > 0 && <Pill tone="warn">{q.flags} report{q.flags === 1 ? "" : "s"}</Pill>}
                  {q.avgScore !== null && <Pill>avg {Math.round(q.avgScore * 100)}% over {q.timesAsked}</Pill>}
                </div>
                <p className="whitespace-pre-wrap">{q.prompt}</p>
                {Array.isArray(q.options) && q.format !== "true_false" && <p className="mt-1 text-slate-600">{(q.options as string[]).join("  ·  ")}</p>}
                {Boolean(q.options) && typeof q.options === "object" && !Array.isArray(q.options) && <p className="mt-1 text-slate-600">{(q.options as { left: string[] }).left.join("  ·  ")}</p>}
                {showAnswer === q.id && q.answer !== undefined && (
                  <div className="mt-1 rounded-md bg-desk p-2"><p><span className="font-medium">Answer:</span> {answerText(q)}</p>{q.rubric && q.rubric.length > 0 && <p><span className="font-medium">Key points:</span> {q.rubric.join("; ")}</p>}{q.explanation && <p className="text-slate-600">{q.explanation}</p>}</div>
                )}
                <div className="mt-1.5 flex flex-wrap gap-x-3 gap-y-1 text-xs">
                  {q.mine && <button className="text-accent underline" onClick={() => setShowAnswer(showAnswer === q.id ? null : q.id)}>{showAnswer === q.id ? "Hide answer" : "Show answer"}</button>}
                  {q.format !== "title_recall" && q.format !== "rearrange" && <button className="text-accent underline" onClick={() => setSpice(spice?.id === q.id ? null : { id: q.id, twist: "scenario_twist", format: "short_answer" })}>Spice it up</button>}
                  {q.mine && q.status === "draft" && <button className="text-accent underline" onClick={() => run("a" + q.id, async () => { await send("PATCH", `/api/bank/${q.id}`, { status: "approved" }); })}>{teacher ? "Approve for class" : "Approve"}</button>}
                  {q.mine && q.status !== "retired" && <button className="text-slate-600 underline" onClick={() => run("r" + q.id, async () => { await send("PATCH", `/api/bank/${q.id}`, { status: "retired" }); })}>Retire</button>}
                  <button className="text-slate-600 underline" onClick={() => run("f" + q.id, async () => { await post(`/api/bank/${q.id}/flag`, { reason: "" }); return "Thanks, reported."; })}>Report a problem</button>
                </div>
                {spice?.id === q.id && (
                  <div className="mt-2 flex flex-wrap items-center gap-2 rounded-md bg-desk p-2">
                    <select className="rounded-md border border-line bg-white px-2 py-1" value={spice.twist} onChange={(e) => setSpice({ ...spice, twist: e.target.value })} aria-label="Twist">{TWISTS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
                    <select className="rounded-md border border-line bg-white px-2 py-1" value={spice.format} onChange={(e) => setSpice({ ...spice, format: e.target.value })} aria-label="Format of the new question">{(["short_answer", "scenario", "long_answer", "error_spot", "mcq"] as Format[]).map((f) => <option key={f} value={f}>{FORMAT_LABEL[f]}</option>)}</select>
                    <Btn disabled={busy !== null} onClick={() => run("s" + q.id, async () => { await post(`/api/bank/${q.id}/spice`, { twist: spice.twist, format: spice.format }); setSpice(null); return `A harder question (level ${Math.min(5, q.difficulty + 1)}) was added.`; })}>{busy === "s" + q.id ? "Writing…" : "Make it harder"}</Btn>
                  </div>
                )}
              </li>
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function CreateForm({ passageId, maxDifficulty, onSaved }: { passageId: string; maxDifficulty: number; onSaved: () => void }) {
  const [format, setFormat] = useState<Format>("mcq");
  const [f, setF] = useState({ prompt: "", options: ["", "", "", ""], correct: 0, tf: true, accepted: "", items: "", pairs: [["", ""], ["", ""], ["", ""]], rubric: "", model: "", explanation: "", difficulty: 2 });
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const subjective = ["short_answer", "long_answer", "error_spot", "scenario"].includes(format);
  const lines = (s: string) => s.split("\n").map((x) => x.trim()).filter(Boolean);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      const body: Record<string, unknown> = { passageId, format, prompt: f.prompt, explanation: f.explanation || undefined, difficulty: Math.min(f.difficulty, maxDifficulty) };
      if (format === "mcq") Object.assign(body, { options: f.options.filter((o) => o.trim()), correctOption: f.correct });
      if (format === "true_false") body.statementIsTrue = f.tf;
      if (format === "fill_blank" || format === "title_recall") body.acceptedAnswers = f.accepted.split(/[,\n]/).map((x) => x.trim()).filter(Boolean);
      if (format === "match_pairs") body.pairs = f.pairs.filter((p) => p[0].trim() && p[1].trim()).map(([left, right]) => ({ left, right }));
      if (format === "rearrange") body.items = lines(f.items);
      if (subjective) Object.assign(body, { rubric: lines(f.rubric), modelAnswer: f.model || undefined });
      await post("/api/bank", body);
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-3 text-sm">
      <div className="flex flex-wrap gap-2">
        <select className="rounded-md border border-line bg-white px-2 py-2" value={format} onChange={(e) => setFormat(e.target.value as Format)} aria-label="Format">{FORMATS.map((x) => <option key={x} value={x}>{FORMAT_LABEL[x]}</option>)}</select>
        <select className="rounded-md border border-line bg-white px-2 py-2" value={f.difficulty} onChange={(e) => setF({ ...f, difficulty: Number(e.target.value) })} aria-label="Level">{[1, 2, 3, 4, 5].map((d) => <option key={d} value={d} disabled={d > maxDifficulty}>Level {d}{d > maxDifficulty ? " (locked)" : ""}</option>)}</select>
      </div>
      <textarea className={inputCls} rows={2} placeholder={format === "fill_blank" ? "Write the sentence and put ___ where the word goes" : format === "title_recall" ? "Show a few lines and ask which chapter or section they are from" : format === "rearrange" ? "Tell the student what to put in order" : "The question"} value={f.prompt} onChange={(e) => setF({ ...f, prompt: e.target.value })} aria-label="Question" />
      {format === "mcq" && (
        <div className="space-y-1.5">
          {f.options.map((o, i) => (
            <label key={i} className="flex items-center gap-2">
              <input type="radio" name="correct" checked={f.correct === i} onChange={() => setF({ ...f, correct: i })} aria-label={`Option ${i + 1} is correct`} />
              <input className={inputCls} placeholder={`Option ${i + 1}`} value={o} onChange={(e) => setF({ ...f, options: f.options.map((x, k) => (k === i ? e.target.value : x)) })} />
            </label>
          ))}
          <p className="text-xs text-slate-500">Select the circle next to the correct option.</p>
        </div>
      )}
      {format === "true_false" && <label className="flex items-center gap-2"><input type="checkbox" checked={f.tf} onChange={(e) => setF({ ...f, tf: e.target.checked })} /> The statement is true</label>}
      {(format === "fill_blank" || format === "title_recall") && <input className={inputCls} placeholder="Accepted answers, separated by commas" value={f.accepted} onChange={(e) => setF({ ...f, accepted: e.target.value })} aria-label="Accepted answers" />}
      {format === "match_pairs" && f.pairs.map((p, i) => (
        <div key={i} className="grid grid-cols-2 gap-2">
          <input className={inputCls} placeholder={`Item ${i + 1}`} value={p[0]} onChange={(e) => setF({ ...f, pairs: f.pairs.map((x, k) => (k === i ? [e.target.value, x[1]] : x)) })} />
          <input className={inputCls} placeholder="Matches" value={p[1]} onChange={(e) => setF({ ...f, pairs: f.pairs.map((x, k) => (k === i ? [x[0], e.target.value] : x)) })} />
        </div>
      ))}
      {format === "rearrange" && <textarea className={inputCls} rows={4} placeholder="Items in the CORRECT order, one per line (they are shuffled for the student)" value={f.items} onChange={(e) => setF({ ...f, items: e.target.value })} aria-label="Items in order" />}
      {subjective && (
        <>
          <textarea className={inputCls} rows={3} placeholder="Key points a good answer must contain, one per line" value={f.rubric} onChange={(e) => setF({ ...f, rubric: e.target.value })} aria-label="Key points" />
          <textarea className={inputCls} rows={2} placeholder="Model answer (optional)" value={f.model} onChange={(e) => setF({ ...f, model: e.target.value })} aria-label="Model answer" />
        </>
      )}
      <input className={inputCls} placeholder="Explanation shown after the quiz (optional)" value={f.explanation} onChange={(e) => setF({ ...f, explanation: e.target.value })} aria-label="Explanation" />
      <ErrorNote message={error} />
      <Btn onClick={save} disabled={busy || f.prompt.trim().length < 5}>{busy ? "Saving…" : "Add to bank"}</Btn>
    </div>
  );
}
