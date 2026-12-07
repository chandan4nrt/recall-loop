"use client";
import { useEffect, useRef, useState } from "react";
import { api, post, type PassageSummary } from "@/lib/client";
import { NORMAL_RATE, SLOW_RATE, useSpeaker } from "@/lib/speech";
import { PronounceButtons, VoicePicker } from "./Pronounce";
import { Btn, Busy, Card, Empty, ErrorNote, inputCls, Pill } from "./ui";

type Game = "spell" | "cards" | "cloze";

export default function WordGames({ passage }: { passage: PassageSummary }) {
  const [game, setGame] = useState<Game>("spell");
  return (
    <>
      <Card title="Word games">
        <div role="tablist" className="flex flex-wrap gap-2 text-sm">
          {([["spell", "Spell bee"], ["cards", "Flashcards"], ["cloze", "Fill in the blanks"]] as const).map(([g, l]) => (
            <button key={g} role="tab" aria-selected={game === g} onClick={() => setGame(g)} className={`rounded-md border px-3 py-1.5 ${game === g ? "border-accent bg-accent-soft text-accent-deep" : "border-line bg-white"}`}>{l}</button>
          ))}
        </div>
        <div className="mt-3"><VoicePicker /></div>
      </Card>
      {game === "spell" && <SpellBee passage={passage} />}
      {game === "cards" && <Flashcards passage={passage} />}
      {game === "cloze" && <Cloze passage={passage} />}
    </>
  );
}

/* ---------------- Spell bee ---------------- */
type Word = { id: string; word: string; clue: string };
type SpellResult = { id: string; word: string; typed: string; correct: boolean };

function SpellBee({ passage }: { passage: PassageSummary }) {
  const sp = useSpeaker();
  const [words, setWords] = useState<Word[] | null>(null);
  const [i, setI] = useState(0);
  const [typed, setTyped] = useState<{ id: string; typed: string }[]>([]);
  const [cur, setCur] = useState("");
  const [showClue, setShowClue] = useState(false);
  const [res, setRes] = useState<{ results: SpellResult[]; correct: number; total: number } | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);

  async function begin() {
    setError(null);
    setRes(null);
    setBusy(true);
    try {
      const r = await api<{ words: Word[] }>(`/api/spelling?passageId=${passage.id}&count=8`);
      setWords(r.words);
      setI(0); setTyped([]); setCur(""); setShowClue(false);
      if (r.words[0]) setTimeout(() => sp.say(r.words[0].word, NORMAL_RATE), 200);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function submit() {
    if (!words) return;
    const all = [...typed, { id: words[i].id, typed: cur }];
    setTyped(all);
    setCur("");
    setShowClue(false);
    if (i + 1 < words.length) {
      setI(i + 1);
      setTimeout(() => { sp.say(words[i + 1].word, NORMAL_RATE); input.current?.focus(); }, 200);
      return;
    }
    setBusy(true);
    try {
      setRes(await post("/api/spelling", { passageId: passage.id, answers: all }));
      setWords(null);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (res) {
    return (
      <Card title={`Spell bee: ${res.correct} of ${res.total}`} action={<Btn onClick={begin}>Play again</Btn>}>
        <ul className="space-y-1 text-sm">
          {res.results.map((r) => (
            <li key={r.id}><Pill tone={r.correct ? "good" : "warn"}>{r.correct ? "Correct" : "Not quite"}</Pill> <span className="font-medium">{r.word}</span>{!r.correct && <span className="text-slate-600"> · you wrote “{r.typed}”</span>} <PronounceButtons text={r.word} compact /></li>
          ))}
        </ul>
        <p className="mt-2 text-xs text-slate-500">Words you miss come back first next time.</p>
      </Card>
    );
  }
  if (!words) {
    return (
      <Card title="Spell bee">
        <p className="text-sm text-slate-600">You hear a word and spell it. Use Slow if it is hard to catch. Words come from this chapter, its key ideas and your own dictionary.</p>
        {!sp.supported && <p className="mt-2 text-sm text-amber-800">Your browser cannot speak words aloud, so this game will not work here. Try Chrome, Edge or Safari.</p>}
        <div className="mt-3"><ErrorNote message={error} /></div>
        <div className="mt-3"><Btn onClick={begin} disabled={busy || !sp.supported}>{busy ? "Choosing words…" : "Start spell bee"}</Btn></div>
      </Card>
    );
  }
  if (words.length === 0) return <Empty>No words to spell yet. Read a chapter first so its key words are prepared.</Empty>;
  const w = words[i];
  return (
    <Card title={`Word ${i + 1} of ${words.length}`}>
      <div className="flex flex-wrap items-center gap-2">
        <Btn onClick={() => sp.say(w.word, NORMAL_RATE)}>Hear the word</Btn>
        <Btn variant="ghost" onClick={() => sp.say(w.word, SLOW_RATE)}>Hear it slowly</Btn>
        <Btn variant="ghost" onClick={() => setShowClue(true)}>Give me the meaning</Btn>
      </div>
      {showClue && <p className="mt-2 text-sm text-slate-700">Meaning: {w.clue.replace(new RegExp(w.word, "gi"), "____")}</p>}
      <input ref={input} className={`${inputCls} mt-3 max-w-xs text-lg tracking-wide`} value={cur} onChange={(e) => setCur(e.target.value)} onKeyDown={(e) => e.key === "Enter" && cur.trim() && submit()} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-label="Spell the word" placeholder="Type the spelling" />
      <div className="mt-3"><ErrorNote message={error} /><Btn onClick={submit} disabled={!cur.trim() || busy}>{i + 1 === words.length ? "Finish" : "Next word"}</Btn></div>
    </Card>
  );
}

/* ---------------- Flashcards ---------------- */
type CardT = { key: string; front: string; back: string; extra: string; source: string; box: number };

function Flashcards({ passage }: { passage: PassageSummary }) {
  const [cards, setCards] = useState<CardT[] | null>(null);
  const [counts, setCounts] = useState({ due: 0, total: 0 });
  const [i, setI] = useState(0);
  const [flip, setFlip] = useState(false);
  const [known, setKnown] = useState(0);
  const [error, setError] = useState<string | null>(null);

  async function load() {
    try {
      const r = await api<{ cards: CardT[]; due: number; total: number }>(`/api/flashcards?passageId=${passage.id}`);
      setCards(r.cards);
      setCounts({ due: r.due, total: r.total });
      setI(0); setFlip(false); setKnown(0);
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [passage.id]);

  async function answer(knew: boolean) {
    if (!cards) return;
    try {
      await post("/api/flashcards", { cardKey: cards[i].key, knew });
      if (knew) setKnown((k) => k + 1);
      setFlip(false);
      setI(i + 1);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!cards) return error ? <ErrorNote message={error} /> : <Busy label="Shuffling cards…" />;
  if (cards.length === 0) return <Empty>No cards due. {counts.total} cards in total, all reviewed for now. Come back later, or add words to your dictionary.</Empty>;
  if (i >= cards.length) return <Card title="Deck finished" action={<Btn onClick={load}>Check for more</Btn>}><p className="text-sm">You knew {known} of {cards.length}. Cards you missed return tomorrow; cards you knew come back after longer gaps.</p></Card>;
  const c = cards[i];
  return (
    <Card title={`Card ${i + 1} of ${cards.length}`}>
      <p className="mb-2 flex items-center gap-2 text-xs text-slate-500"><Pill>{c.source}</Pill> Box {c.box} of 5 · {counts.due} due</p>
      <button type="button" onClick={() => setFlip(!flip)} className="flex min-h-[10rem] w-full items-center justify-center rounded-lg border border-line bg-desk p-6 text-center" aria-live="polite" aria-label={flip ? "Answer side, press to flip" : "Question side, press to flip"}>
        <div>
          {!flip ? <p className="font-display text-3xl">{c.front}</p> : <><p className="text-lg">{c.back}</p>{c.extra && <p className="mt-2 text-sm text-accent-deep">{c.extra}</p>}</>}
          <p className="mt-3 text-xs text-slate-500">{flip ? "Press to flip back" : "Press to see the answer"}</p>
        </div>
      </button>
      <div className="mt-3 flex flex-wrap items-center gap-2">
        <PronounceButtons text={flip ? c.back : c.front} />
        {flip ? (
          <><Btn onClick={() => answer(true)}>I knew it</Btn><Btn variant="warn" onClick={() => answer(false)}>Not yet</Btn></>
        ) : <Btn variant="ghost" onClick={() => setFlip(true)}>Show answer</Btn>}
      </div>
      <ErrorNote message={error} />
    </Card>
  );
}

/* ---------------- Fill in the blanks (cloze) ---------------- */
type ParaLite = { id: string; idx: number; text: string };
type ClozeData = { seed: string; level: number; tokens: ({ t: string } | { blank: number })[]; blanks: { id: number; length: number; firstLetter: string | null }[] };
type ClozeRes = { results: { id: number; answer: string; typed: string; correct: boolean }[]; correct: number; total: number };

function Cloze({ passage }: { passage: PassageSummary }) {
  const [paras, setParas] = useState<ParaLite[] | null>(null);
  const [pid, setPid] = useState("");
  const [level, setLevel] = useState(1);
  const [data, setData] = useState<ClozeData | null>(null);
  const [ans, setAns] = useState<Record<string, string>>({});
  const [res, setRes] = useState<ClozeRes | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    api<{ paragraphs: ParaLite[] }>(`/api/paragraphs?passageId=${passage.id}`).then((r) => { setParas(r.paragraphs); setPid(r.paragraphs[0]?.id ?? ""); }).catch((e) => setError((e as Error).message));
  }, [passage.id]);

  async function load(fresh = true) {
    if (!pid) return;
    setRes(null);
    setError(null);
    try {
      const d = await api<ClozeData>(`/api/cloze?paragraphId=${pid}&level=${level}${fresh ? "" : `&seed=${data?.seed ?? ""}`}`);
      setData(d);
      setAns({});
    } catch (e) {
      setError((e as Error).message);
    }
  }
  useEffect(() => {
    if (pid) void load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pid, level]);

  async function check() {
    if (!data) return;
    try {
      setRes(await post<ClozeRes>("/api/cloze/check", { paragraphId: pid, level: data.level, seed: data.seed, answers: ans }));
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!paras) return error ? <ErrorNote message={error} /> : <Busy label="Loading paragraphs…" />;
  return (
    <Card title="Fill in the blanks">
      <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
        <select className="rounded-md border border-line bg-white px-2 py-2" value={pid} onChange={(e) => setPid(e.target.value)} aria-label="Paragraph">{paras.map((p) => <option key={p.id} value={p.id}>Paragraph {p.idx + 1}: {p.text.slice(0, 40)}…</option>)}</select>
        <select className="rounded-md border border-line bg-white px-2 py-2" value={level} onChange={(e) => setLevel(Number(e.target.value))} aria-label="Difficulty"><option value={1}>Easy (a few blanks, first letter shown)</option><option value={2}>Medium</option><option value={3}>Hard (most key words hidden)</option></select>
        <Btn variant="ghost" onClick={() => load(true)}>New blanks</Btn>
      </div>
      <ErrorNote message={error} />
      {data && (
        <>
          <p className="max-w-prose font-display text-[18px] leading-10">
            {data.tokens.map((t, k) => {
              if ("t" in t) return <span key={k}>{t.t}</span>;
              const b = data.blanks.find((x) => x.id === t.blank)!;
              const r = res?.results.find((x) => x.id === b.id);
              return (
                <span key={k} className="inline-block align-baseline">
                  <input
                    value={ans[String(b.id)] ?? ""}
                    onChange={(e) => setAns({ ...ans, [String(b.id)]: e.target.value })}
                    disabled={Boolean(res)}
                    placeholder={b.firstLetter ? `${b.firstLetter}…` : ""}
                    style={{ width: `${Math.max(5, b.length + 1)}ch` }}
                    className={`mx-0.5 rounded border-b-2 bg-white px-1 text-center text-[16px] ${r ? (r.correct ? "border-accent text-accent-deep" : "border-red-600 text-red-800") : "border-slate-400"}`}
                    aria-label={`Blank ${b.id + 1}, ${b.length} letters`}
                    autoComplete="off" spellCheck={false}
                  />
                  {r && !r.correct && <span className="mx-0.5 text-sm text-accent-deep">({r.answer})</span>}
                </span>
              );
            })}
          </p>
          <div className="mt-3 flex items-center gap-3">
            {!res ? <Btn onClick={check}>Check answers</Btn> : <><Pill tone={res.correct === res.total ? "good" : "warn"}>{res.correct} of {res.total}</Pill><Btn onClick={() => load(true)}>Try new blanks</Btn></>}
          </div>
        </>
      )}
    </Card>
  );
}
