"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { api, uuid, type PassageSummary } from "@/lib/client";
import HintLadder from "./HintLadder";
import { Btn, Card, Empty, ErrorNote, inputCls } from "./ui";

type Kit = {
  passage: { id: string; title: string };
  breadcrumbs: { id: string; question: string; hook: string | null; skeleton: string | null }[];
  anchorPrompt: string;
  hintsReady: boolean;
};

const CYCLE_S = 7.5; // two physiological sighs fill 15 seconds
const TOTAL_S = 15;

/** Phase and circle scale at time t seconds into the 15-second exercise. */
function breathAt(t: number): { phase: string; scale: number } {
  const c = t % CYCLE_S;
  if (c < 2) return { phase: "Breathe in through your nose", scale: 0.55 + (c / 2) * 0.3 };
  if (c < 3) return { phase: "A second small sip of air", scale: 0.85 + ((c - 2) / 1) * 0.15 };
  return { phase: "Long slow breath out through your mouth", scale: 1 - ((c - 3) / (CYCLE_S - 3)) * 0.45 };
}

export default function ExamPanicReset({ passage }: { passage: PassageSummary }) {
  const cacheKey = `panic-kit:${passage.id}`;
  const padKey = `panic-pad:${passage.id}`;
  const [kit, setKit] = useState<Kit | null>(null);
  const [offline, setOffline] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [pad, setPad] = useState("");
  const [sessionId] = useState(() => uuid());
  const [marks, setMarks] = useState(5);

  useEffect(() => {
    try {
      setPad(localStorage.getItem(padKey) ?? "");
    } catch {
      /* storage unavailable */
    }
    api<Kit>(`/api/panic?passageId=${passage.id}`)
      .then((k) => {
        setKit(k);
        try {
          localStorage.setItem(cacheKey, JSON.stringify(k));
        } catch {
          /* ignore */
        }
      })
      .catch((e) => {
        try {
          const cached = localStorage.getItem(cacheKey);
          if (cached) {
            setKit(JSON.parse(cached) as Kit);
            setOffline(true);
            return;
          }
        } catch {
          /* ignore */
        }
        setError((e as Error).message);
      });
  }, [passage.id, cacheKey, padKey]);

  const savePad = (v: string) => {
    setPad(v);
    try {
      localStorage.setItem(padKey, v);
    } catch {
      /* ignore */
    }
  };

  return (
    <>
      <Card>
        <h2 className="text-xl font-semibold">Blanked out? You still know this. Start here.</h2>
        <p className="mt-1 text-sm text-slate-600">Work down the page. Each step is small. Stop as soon as the answer comes back.</p>
        {offline && <p className="mt-2 text-sm text-amber-900">You are offline. Steps 1 to 4 still work. Hints need a connection.</p>}
      </Card>

      <Card title="1. Breathe for 15 seconds">
        <SighTimer />
      </Card>

      <Card title="2. Your own hooks">
        <ErrorNote message={error} />
        {kit && kit.breadcrumbs.length === 0 && <Empty>You have not saved any hooks for this passage. Add a breadcrumb or three-box flow when you write questions, and they will show up here.</Empty>}
        {kit && kit.breadcrumbs.length > 0 && (
          <ul className="space-y-3">
            {kit.breadcrumbs.map((b) => (
              <li key={b.id} className="rounded-md border border-line p-3">
                {b.skeleton && <p className="font-display text-xl">{b.skeleton}</p>}
                {b.hook && <p className="text-[15px]">{b.hook}</p>}
                <p className="mt-1 text-xs text-slate-500">From your question: {b.question}</p>
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card title="3. One easy thing to say">
        <p className="text-[15px]">{kit?.anchorPrompt ?? "Write the first thing you remember, even one word."}</p>
      </Card>

      <Card title="4. Margin scratchpad">
        <label htmlFor="pad" className="mb-1 block text-sm text-slate-600">
          Dump keywords, formulas, anything. Do not make it neat. It is saved on this device.
        </label>
        <textarea id="pad" className={inputCls} rows={5} value={pad} onChange={(e) => savePad(e.target.value)} />
      </Card>

      <Card title="5. Still stuck? Take a hint">
        <div className="mb-3 flex items-center gap-2 text-sm">
          <label htmlFor="marks">This question is worth</label>
          <input id="marks" type="number" min={1} max={100} value={marks} onChange={(e) => setMarks(Math.max(1, Number(e.target.value) || 1))} className="w-20 rounded-md border border-line px-2 py-1" />
          <span>marks</span>
        </div>
        {offline || !kit?.hintsReady ? (
          <Empty>{offline ? "Hints need a connection." : "Hints for this passage are not ready yet."}</Empty>
        ) : (
          <HintLadder passageId={passage.id} sessionId={sessionId} questionMarks={marks} />
        )}
        <p className="mt-3 text-xs text-slate-500">Each hint costs marks, shown before you open it. Opening a hint you already unlocked is free.</p>
      </Card>
    </>
  );
}

function SighTimer() {
  const [t, setT] = useState<number | null>(null);
  const [reduced, setReduced] = useState(false);
  const raf = useRef<number | null>(null);
  const startedAt = useRef(0);

  useEffect(() => {
    setReduced(window.matchMedia("(prefers-reduced-motion: reduce)").matches);
    return () => {
      if (raf.current) cancelAnimationFrame(raf.current);
    };
  }, []);

  const tick = useCallback(() => {
    const el = (performance.now() - startedAt.current) / 1000;
    if (el >= TOTAL_S) {
      setT(TOTAL_S);
      return;
    }
    setT(el);
    raf.current = requestAnimationFrame(tick);
  }, []);

  function start() {
    startedAt.current = performance.now();
    setT(0);
    raf.current = requestAnimationFrame(tick);
  }

  const done = t !== null && t >= TOTAL_S;
  const running = t !== null && !done;
  const b = running && t !== null ? breathAt(t) : null;
  const left = t === null ? TOTAL_S : Math.max(0, Math.ceil(TOTAL_S - t));

  return (
    <div className="flex flex-col items-center gap-4 py-2">
      <div className="relative flex h-56 w-56 items-center justify-center" aria-hidden={!running}>
        <div
          className="absolute inset-0 rounded-full bg-accent-soft"
          style={{ transform: `scale(${reduced ? 1 : (b?.scale ?? 0.55)})`, transition: "transform 80ms linear" }}
        />
        <span className="relative font-display text-5xl font-semibold text-accent-deep">{left}</span>
      </div>
      <p aria-live="polite" className="min-h-[1.5rem] text-center text-[15px] font-medium">
        {t === null && "Two slow sighs. Breathe in, a second sip in, then a long breath out."}
        {running && b?.phase}
        {done && "Done. Notice your shoulders drop, then move to the next step."}
      </p>
      {!running && (
        <Btn onClick={start}>{done ? "Do it again" : "Start 15 seconds"}</Btn>
      )}
    </div>
  );
}
