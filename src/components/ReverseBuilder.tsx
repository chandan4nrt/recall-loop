"use client";
import { useEffect, useState } from "react";
import { api, pct, post, type Metrics, type PassageSummary } from "@/lib/client";
import ChallengeBox from "./ChallengeBox";
import { Btn, Busy, Card, Empty, ErrorNote, inputCls, Pill } from "./ui";

type Prompt = { id: string; type: string; text: string };
type Skel = { nodeKey: string; title: string };
type Result = {
  attemptId: string;
  retainedCoreTruths: string[];
  misconceptions: { statement: string; correction: string }[];
  omittedTerms: string[];
  fidelityScore: number;
  orderScore: number;
  masteryMetrics: Metrics;
};

export default function ReverseBuilder({ passage }: { passage: PassageSummary }) {
  const [prompts, setPrompts] = useState<Prompt[]>([]);
  const [order, setOrder] = useState<Skel[]>([]);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<Result | null>(null);
  const [loaded, setLoaded] = useState(false);

  async function load() {
    setLoaded(false);
    setResult(null);
    setAnswers({});
    try {
      const r = await api<{ prompts: Prompt[]; skeleton: Skel[] }>(`/api/reconstruct?passageId=${passage.id}`);
      setPrompts(r.prompts);
      setOrder(r.skeleton);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setLoaded(true);
    }
  }

  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passage.id]);

  const move = (i: number, d: -1 | 1) =>
    setOrder((o) => {
      const j = i + d;
      if (j < 0 || j >= o.length) return o;
      const c = [...o];
      [c[i], c[j]] = [c[j], c[i]];
      return c;
    });

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const r = await post<Result>("/api/reconstruct", {
        passageId: passage.id,
        orderKeys: order.map((o) => o.nodeKey),
        answers: prompts.map((p) => ({ promptId: p.id, text: answers[p.id] ?? "" })),
      });
      setResult(r);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (!loaded) return <Busy label="Preparing your prompts…" />;
  if (!order.length) return <><ErrorNote message={error} /><Empty>Nothing to rebuild yet.</Empty></>;

  const filled = Object.values(answers).filter((a) => a.trim()).length;

  return (
    <>
      <Card title="Rebuild the chapter from memory">
        <p className="text-sm text-slate-600">The passage stays hidden. Put the ideas in the order the chapter builds them, then answer the prompts from your own memory.</p>
      </Card>

      <Card title="1. Order the ideas">
        <ol className="space-y-2">
          {order.map((o, i) => (
            <li key={o.nodeKey} className="flex items-center gap-2 rounded-md border border-line bg-white px-3 py-2 text-sm">
              <span className="w-6 text-slate-500">{i + 1}.</span>
              <span className="flex-1">{o.title}</span>
              <button className="rounded border border-line px-2 py-0.5 disabled:opacity-40" onClick={() => move(i, -1)} disabled={i === 0} aria-label={`Move ${o.title} up`}>↑</button>
              <button className="rounded border border-line px-2 py-0.5 disabled:opacity-40" onClick={() => move(i, 1)} disabled={i === order.length - 1} aria-label={`Move ${o.title} down`}>↓</button>
            </li>
          ))}
        </ol>
      </Card>

      <Card title="2. Answer from memory">
        {prompts.length === 0 ? (
          <Empty>You have no questions for this passage yet. Write some first, or just submit the order.</Empty>
        ) : (
          <ul className="space-y-4">
            {prompts.map((p, i) => (
              <li key={p.id}>
                <label className="block">
                  <span className="mb-1 flex items-center gap-2 text-sm font-medium">
                    {i + 1}. {p.text} <Pill>{p.type}</Pill>
                  </span>
                  <textarea className={inputCls} rows={3} value={answers[p.id] ?? ""} onChange={(e) => setAnswers((a) => ({ ...a, [p.id]: e.target.value }))} disabled={Boolean(result)} />
                </label>
              </li>
            ))}
          </ul>
        )}
        <div className="mt-4 space-y-2">
          <ErrorNote message={error} />
          {busy && <Busy label="Comparing your answers with the passage…" />}
          {!result ? (
            <Btn onClick={submit} disabled={busy || (prompts.length > 0 && filled === 0)}>
              Compare with the passage
            </Btn>
          ) : (
            <Btn variant="ghost" onClick={load}>
              Try again with fresh prompts
            </Btn>
          )}
        </div>
      </Card>

      {result && (
        <Card title={`Fidelity ${pct(result.fidelityScore)}`}>
          <p className="mb-3 text-sm text-slate-600">Order accuracy {pct(result.orderScore)}. Mastery is now {Math.round(result.masteryMetrics.composite)}.</p>
          <Block title="What you kept" items={result.retainedCoreTruths} tone="good" />
          {result.misconceptions.length > 0 && (
            <div className="mt-4">
              <h3 className="mb-1 font-semibold">Things to fix</h3>
              <ul className="space-y-2 text-sm">
                {result.misconceptions.map((m, i) => (
                  <li key={i} className="rounded-md bg-red-50 p-3">
                    <p className="text-red-900">You wrote: {m.statement}</p>
                    <p className="text-slate-800">Passage says: {m.correction}</p>
                  </li>
                ))}
              </ul>
            </div>
          )}
          <Block title="Left out" items={result.omittedTerms} tone="warn" />
          <ChallengeBox targetType="reconstruction" targetId={result.attemptId} />
        </Card>
      )}
    </>
  );
}

function Block({ title, items, tone }: { title: string; items: string[]; tone: "good" | "warn" }) {
  if (!items.length) return null;
  return (
    <div className="mt-4">
      <h3 className="mb-1 font-semibold">{title}</h3>
      <ul className="flex flex-wrap gap-2 text-sm">
        {items.map((t, i) => (
          <li key={i}>
            <Pill tone={tone}>{t}</Pill>
          </li>
        ))}
      </ul>
    </div>
  );
}
