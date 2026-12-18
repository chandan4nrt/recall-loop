"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, pct, post, type PassageSummary } from "@/lib/client";
import { FORMAT_LABEL, type Format } from "@/lib/grading";
import AnswerBox, { type AnswerMode } from "./AnswerBox";
import IntegrityCamera from "./IntegrityCamera";
import { PronounceButtons } from "./Pronounce";
import { Btn, Busy, Card, Empty, ErrorNote, inputCls, Pill } from "./ui";

type ListItem = { id: string; title: string; kind: string; dueAt: string; isDue: boolean; status: string; score: number | null; items: number };
type Confidence = "low" | "medium" | "high";
type Item = {
  itemId: string; id: string; format: Format; prompt: string; options: unknown; marks: number; answered: boolean; response: unknown; selfConfidence?: Confidence;
  score?: number | null; feedback?: string; missedIdeas?: string[]; correct?: string; explanation?: string;
};
type Quiz = { id: string; title: string; status: string; score: number | null; cameraRequired: boolean; items: Item[] };
type Finish = { score: number; comprehensiveQuestions: number; missedIdeas: string[]; needsRevision: boolean };
const CONFIDENCE_LABEL: Record<Confidence, string> = { low: "Not sure", medium: "Fairly sure", high: "Very sure" };

export default function QuizView({ passage }: { passage: PassageSummary }) {
  const [list, setList] = useState<ListItem[] | null>(null);
  const [quiz, setQuiz] = useState<Quiz | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [finish, setFinish] = useState<Finish | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const loadList = useCallback(async () => {
    try {
      setList((await api<{ quizzes: ListItem[] }>(`/api/quizzes?passageId=${passage.id}`)).quizzes);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [passage.id]);
  useEffect(() => {
    void loadList();
  }, [loadList]);

  async function open(id: string) {
    setQuiz(await api<Quiz>(`/api/quizzes/${id}`));
  }
  async function start(quizId?: string) {
    setBusy(quizId ?? "new");
    setError(null);
    setFinish(null);
    try {
      const r = await post<{ id: string; warnings: string[] }>("/api/quizzes", { passageId: passage.id, quizId });
      setWarnings(r.warnings);
      await open(r.id);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  if (quiz) return <Taking quiz={quiz} warnings={warnings} finish={finish} onFinish={(f) => setFinish(f)} reload={() => open(quiz.id)} onExit={() => { setQuiz(null); setFinish(null); void loadList(); }} />;

  return (
    <>
      <Card title="Quizzes" action={<Btn onClick={() => start()} disabled={busy !== null}>{busy === "new" ? "Building your quiz…" : "Start a practice quiz"}</Btn>}>
        <p className="text-sm text-slate-600">A quiz mixes a title question, an ordering question, objective and written questions. Ideas you are weaker on come up more. Your first quiz arrives a few days after you finish writing questions.</p>
        <div className="mt-2"><ErrorNote message={error} /></div>
      </Card>
      {!list ? <Busy label="Loading…" /> : list.length === 0 ? <Empty>No quizzes yet. Get your questions accepted in Write questions and a quiz is scheduled for you.</Empty> : (
        <Card title="Your quizzes">
          <ul className="divide-y divide-line">
            {list.map((z) => (
              <li key={z.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-medium">{z.title}</p>
                  <p className="text-slate-600">
                    {z.status === "done" ? <>Finished · <Pill tone={(z.score ?? 0) >= 0.6 ? "good" : "warn"}>{pct(z.score ?? 0)}</Pill></> : z.isDue ? <Pill tone="good">Ready now</Pill> : <>Opens {new Date(z.dueAt).toLocaleDateString()} <span className="text-slate-500">(you can start early)</span></>}
                  </p>
                </div>
                {z.status === "done" ? <Btn variant="ghost" onClick={() => open(z.id)}>Review</Btn> : <Btn onClick={() => (z.status === "ready" ? open(z.id) : start(z.id))} disabled={busy !== null}>{busy === z.id ? "Building…" : z.status === "ready" ? "Continue" : "Start"}</Btn>}
              </li>
            ))}
          </ul>
        </Card>
      )}
    </>
  );
}

function Taking({ quiz, warnings, finish, onFinish, reload, onExit }: { quiz: Quiz; warnings: string[]; finish: Finish | null; onFinish: (f: Finish) => void; reload: () => Promise<void>; onExit: () => void }) {
  const done = quiz.status === "done";
  const [i, setI] = useState(0);
  const [resp, setResp] = useState<Record<string, unknown>>(() => Object.fromEntries(quiz.items.filter((x) => x.answered).map((x) => [x.itemId, x.response])));
  const [mode, setMode] = useState<AnswerMode>("typed");
  const [confidence, setConfidence] = useState<Record<string, Confidence>>(() => Object.fromEntries(quiz.items.map((x) => [x.itemId, x.selfConfidence ?? "medium"])));
  const [cameraOk, setCameraOk] = useState(!quiz.cameraRequired);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const started = useRef(Date.now());
  const item = quiz.items[i];

  useEffect(() => {
    started.current = Date.now();
    setMode("typed");
  }, [i]);

  async function saveCurrent(): Promise<boolean> {
    const r = resp[item.itemId];
    if (r === undefined || r === "") return true;
    if (item.format === "match_pairs" && (r as number[]).some((x) => x < 0)) {
      setError("Choose a match for every item first.");
      return false;
    }
    setBusy(true);
    setError(null);
    try {
      await post(`/api/quizzes/${quiz.id}/answer`, { itemId: item.itemId, response: r, answerMode: mode, latencyMs: Date.now() - started.current, confidence: confidence[item.itemId] ?? "medium" });
      return true;
    } catch (e) {
      setError((e as Error).message);
      return false;
    } finally {
      setBusy(false);
    }
  }
  async function next() {
    if (await saveCurrent()) setI((x) => Math.min(quiz.items.length - 1, x + 1));
  }
  async function submit() {
    if (!(await saveCurrent())) return;
    setBusy(true);
    try {
      onFinish(await post<Finish>(`/api/quizzes/${quiz.id}/finish`, {}));
      await reload();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!cameraOk) return <Card title={quiz.title}><IntegrityCamera quizId={quiz.id} onReady={() => setCameraOk(true)} /></Card>;

  if (done) {
    return (
      <>
        <Card title={`${quiz.title}: ${pct(quiz.score ?? 0)}`} action={<Btn variant="ghost" onClick={onExit}>Back to quizzes</Btn>}>
          {finish && (
            <div className="mb-3 space-y-1 text-sm">
              {finish.comprehensiveQuestions > 0 && <p><Pill tone="good">{finish.comprehensiveQuestions} question{finish.comprehensiveQuestions === 1 ? "" : "s"} covered a whole paragraph</Pill> These count the most in your score.</p>}
              {finish.missedIdeas.length > 0 && <p className="text-amber-900">Points you missed: {finish.missedIdeas.join(", ")}.</p>}
              {finish.needsRevision && <p className="text-amber-900">This score is under 60%. Revisit those ideas in Practice, then try another quiz.</p>}
            </div>
          )}
          <ol className="space-y-4">
            {quiz.items.map((it, k) => (
              <li key={it.itemId} className="rounded-md border border-line p-3 text-sm">
                <p className="mb-1 flex flex-wrap gap-1.5"><Pill>{FORMAT_LABEL[it.format]}</Pill><Pill tone={(it.score ?? 0) >= 0.6 ? "good" : "warn"}>{pct(it.score ?? 0)}</Pill><Pill>Confidence: {CONFIDENCE_LABEL[it.selfConfidence ?? "medium"]}</Pill></p>
                <p className="whitespace-pre-wrap font-medium">{k + 1}. {it.prompt}</p>
                <p className="mt-1">Your answer: <span className="text-slate-700">{summarise(it)}</span></p>
                <p className="text-accent-deep">Correct: {it.correct}</p>
                {it.feedback && <p className="text-slate-600">{it.feedback}</p>}
                {it.missedIdeas && it.missedIdeas.length > 0 && <p className="text-amber-900">Missed: {it.missedIdeas.join(", ")}</p>}
                {it.explanation && <p className="text-slate-500">{it.explanation}</p>}
              </li>
            ))}
          </ol>
        </Card>
      </>
    );
  }

  const answeredCount = quiz.items.filter((x) => resp[x.itemId] !== undefined && resp[x.itemId] !== "" && !(x.format === "match_pairs" && (resp[x.itemId] as number[]).some((n) => n < 0))).length;
  return (
    <>
      <Card title={quiz.title} action={<Btn variant="ghost" onClick={onExit}>Save and leave</Btn>}>
        {warnings.map((w) => <p key={w} className="mb-2 text-sm text-amber-800">{w}</p>)}
        {quiz.cameraRequired && <div className="mb-3"><IntegrityCamera quizId={quiz.id} onReady={() => undefined} /></div>}
        <p className="mb-2 text-sm text-slate-600">Question {i + 1} of {quiz.items.length} · {answeredCount} answered · {item.marks} mark{item.marks === 1 ? "" : "s"}</p>
        <div className="mb-1 flex flex-wrap items-center gap-2"><Pill>{FORMAT_LABEL[item.format]}</Pill><PronounceButtons text={item.prompt.replace(/___/g, "blank")} compact /></div>
        <p className="mb-3 whitespace-pre-wrap text-[16px] font-medium">{item.prompt}</p>
        <div className="mb-3">
          <p className="mb-1 text-sm text-slate-600">How sure are you before seeing the result?</p>
          <div className="flex flex-wrap gap-2">
            {(Object.keys(CONFIDENCE_LABEL) as Confidence[]).map((level) => (
              <button
                key={level}
                type="button"
                aria-pressed={(confidence[item.itemId] ?? "medium") === level}
                onClick={() => setConfidence({ ...confidence, [item.itemId]: level })}
                className={`rounded-full border px-3 py-1 text-xs font-medium transition-colors ${(confidence[item.itemId] ?? "medium") === level ? "border-accent bg-accent-soft text-accent-deep" : "border-line bg-white text-slate-600 hover:bg-desk"}`}
              >
                {CONFIDENCE_LABEL[level]}
              </button>
            ))}
          </div>
        </div>
        <Input item={item} value={resp[item.itemId]} onChange={(v) => setResp({ ...resp, [item.itemId]: v })} onMode={setMode} />
        <div className="mt-3"><ErrorNote message={error} /></div>
        <div className="mt-3 flex flex-wrap gap-2">
          <Btn variant="ghost" disabled={i === 0 || busy} onClick={() => setI(i - 1)}>Back</Btn>
          {i < quiz.items.length - 1 ? <Btn disabled={busy} onClick={next}>{busy ? "Saving…" : "Save and next"}</Btn> : <Btn disabled={busy} onClick={submit}>{busy ? "Marking…" : "Finish quiz"}</Btn>}
          {i < quiz.items.length - 1 && answeredCount === quiz.items.length && <Btn variant="warn" disabled={busy} onClick={submit}>Finish now</Btn>}
        </div>
      </Card>
    </>
  );
}

function summarise(it: Item): string {
  const r = it.response;
  if (r === null || r === undefined) return "No answer";
  if (it.format === "mcq") return String((it.options as string[])[r as number]);
  if (it.format === "true_false") return r ? "True" : "False";
  if (it.format === "match_pairs") { const o = it.options as { left: string[]; right: string[] }; return (r as number[]).map((x, k) => `${o.left[k]} → ${o.right[x]}`).join("; "); }
  if (it.format === "rearrange") return (r as string[]).join(" → ");
  return String(r);
}

function Input({ item, value, onChange, onMode }: { item: Item; value: unknown; onChange: (v: unknown) => void; onMode: (m: AnswerMode) => void }) {
  switch (item.format) {
    case "mcq":
      return (
        <div role="radiogroup" className="space-y-2">
          {(item.options as string[]).map((o, k) => (
            <label key={k} className={`flex cursor-pointer items-center gap-2 rounded-md border p-2 text-sm ${value === k ? "border-accent bg-accent-soft" : "border-line"}`}>
              <input type="radio" name={item.itemId} checked={value === k} onChange={() => onChange(k)} /> {o}
            </label>
          ))}
        </div>
      );
    case "true_false":
      return <div className="flex gap-2">{[true, false].map((v) => <Btn key={String(v)} variant={value === v ? "primary" : "ghost"} onClick={() => onChange(v)}>{v ? "True" : "False"}</Btn>)}</div>;
    case "fill_blank":
    case "title_recall":
      return <input className={inputCls} value={(value as string) ?? ""} onChange={(e) => onChange(e.target.value)} placeholder="Type your answer" aria-label="Your answer" />;
    case "match_pairs": {
      const o = item.options as { left: string[]; right: string[] };
      const v = (value as number[] | undefined) ?? [];
      return (
        <div className="space-y-2 text-sm">
          {o.left.map((l, k) => (
            <label key={k} className="flex items-center gap-3"><span className="w-1/2">{l}</span>
              <select className="w-1/2 rounded-md border border-line bg-white px-2 py-1.5" value={v[k] ?? ""} onChange={(e) => { const n = [...(o.left.map((_, x) => v[x] ?? -1))]; n[k] = Number(e.target.value); onChange(n); }} aria-label={`Match for ${l}`}>
                <option value="" disabled>Choose…</option>
                {o.right.map((r, x) => <option key={x} value={x}>{r}</option>)}
              </select>
            </label>
          ))}
          <p className="text-xs text-slate-500">Choose a match for every item.</p>
        </div>
      );
    }
    case "rearrange": {
      const order = (value as string[] | undefined) ?? (item.options as string[]);
      const move = (k: number, d: -1 | 1) => { const n = [...order]; const j = k + d; if (j < 0 || j >= n.length) return; [n[k], n[j]] = [n[j], n[k]]; onChange(n); };
      return (
        <ol className="space-y-1.5 text-sm">
          {order.map((o, k) => (
            <li key={o} className="flex items-center gap-2 rounded-md border border-line bg-white px-3 py-1.5"><span className="w-5 text-slate-500">{k + 1}.</span><span className="flex-1">{o}</span>
              <button className="rounded border border-line px-2 disabled:opacity-40" disabled={k === 0} onClick={() => move(k, -1)} aria-label={`Move ${o} up`}>↑</button>
              <button className="rounded border border-line px-2 disabled:opacity-40" disabled={k === order.length - 1} onClick={() => move(k, 1)} aria-label={`Move ${o} down`}>↓</button>
            </li>
          ))}
          {value === undefined && <li className="text-xs text-slate-500">Move items to put them in order. Press Save and next when it looks right.</li>}
        </ol>
      );
    }
    default:
      return <AnswerBox value={(value as string) ?? ""} onChange={onChange} onModeChange={onMode} rows={6} />;
  }
}
