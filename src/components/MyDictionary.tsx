"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, post, type PassageSummary } from "@/lib/client";
import { PronounceButtons } from "./Pronounce";
import { Btn, Busy, Card, Empty, ErrorNote, inputCls, Pill } from "./ui";

type Entry = { id: string; term: string; meaning: string; ownLanguageMeaning: string; example: string; scopeType: "subject" | "chapter" | "topic"; scopeKey: string; scopeLabel: string; source: string };

const SCOPE_NAME = { subject: "Subject", chapter: "Chapter", topic: "Topic" } as const;

/** My dictionary: my own words and meanings, kept by subject, chapter or topic. */
export default function MyDictionary({ passage }: { passage: PassageSummary | null }) {
  const [all, setAll] = useState<Entry[] | null>(null);
  const [scopeType, setScopeType] = useState<"" | Entry["scopeType"]>("");
  const [scopeKey, setScopeKey] = useState("");
  const [q, setQ] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [draft, setDraft] = useState({ meaning: "", own: "", example: "" });
  const [add, setAdd] = useState({ term: "", meaning: "", own: "", example: "", scope: "chapter" as Entry["scopeType"], topic: "" });

  const load = useCallback(async () => {
    try {
      setAll((await api<{ entries: Entry[] }>("/api/dictionary")).entries);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  const keys = useMemo(() => {
    const m = new Map<string, string>();
    (all ?? []).filter((e) => !scopeType || e.scopeType === scopeType).forEach((e) => m.set(e.scopeKey, e.scopeLabel));
    return [...m.entries()];
  }, [all, scopeType]);

  const shown = (all ?? []).filter((e) => (!scopeType || e.scopeType === scopeType) && (!scopeKey || e.scopeKey === scopeKey) && (!q || e.term.toLowerCase().includes(q.toLowerCase())));
  const grouped = useMemo(() => {
    const g = new Map<string, Entry[]>();
    for (const e of shown) g.set(`${SCOPE_NAME[e.scopeType]}: ${e.scopeLabel}`, [...(g.get(`${SCOPE_NAME[e.scopeType]}: ${e.scopeLabel}`) ?? []), e]);
    return [...g.entries()];
  }, [shown]);

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const send = (m: string, u: string, b?: unknown) => api<unknown>(u, { method: m, headers: { "Content-Type": "application/json" }, body: b ? JSON.stringify(b) : undefined });

  return (
    <>
      {passage && (
        <Card title="Add a word">
          <p className="mb-2 text-sm text-slate-600">New words are saved against “{passage.chapterTitle}”. You can also tap a word while reading.</p>
          <div className="grid gap-2 sm:grid-cols-2">
            <input className={inputCls} placeholder="Word" value={add.term} onChange={(e) => setAdd({ ...add, term: e.target.value })} aria-label="Word" />
            <input className={inputCls} placeholder="Meaning" value={add.meaning} onChange={(e) => setAdd({ ...add, meaning: e.target.value })} aria-label="Meaning" />
            <input className={inputCls} placeholder="Meaning in your own language (optional)" value={add.own} onChange={(e) => setAdd({ ...add, own: e.target.value })} aria-label="Meaning in your language" />
            <input className={inputCls} placeholder="Example sentence (optional)" value={add.example} onChange={(e) => setAdd({ ...add, example: e.target.value })} aria-label="Example" />
          </div>
          <div className="mt-2 flex flex-wrap items-center gap-2">
            <select className="rounded-md border border-line bg-white px-2 py-2 text-sm" value={add.scope} onChange={(e) => setAdd({ ...add, scope: e.target.value as Entry["scopeType"] })} aria-label="Where to keep it">
              <option value="chapter">This chapter</option>
              <option value="subject">Whole subject</option>
              <option value="topic">A topic</option>
            </select>
            {add.scope === "topic" && <input className="w-36 rounded-md border border-line px-2 py-2 text-sm" placeholder="Topic" value={add.topic} onChange={(e) => setAdd({ ...add, topic: e.target.value })} aria-label="Topic" />}
            <Btn disabled={!add.term.trim() || !add.meaning.trim()} onClick={() => run(async () => { await post("/api/dictionary", { passageId: passage.id, term: add.term, meaning: add.meaning, ownLanguageMeaning: add.own, example: add.example, scopeType: add.scope, topic: add.scope === "topic" ? add.topic : undefined }); setAdd({ term: "", meaning: "", own: "", example: "", scope: add.scope, topic: add.topic }); })}>Save word</Btn>
          </div>
        </Card>
      )}

      <Card title="My dictionary">
        <div className="mb-3 flex flex-wrap items-center gap-2 text-sm">
          <select className="rounded-md border border-line bg-white px-2 py-2" value={scopeType} onChange={(e) => { setScopeType(e.target.value as typeof scopeType); setScopeKey(""); }} aria-label="Show">
            <option value="">All words</option>
            <option value="subject">By subject</option>
            <option value="chapter">By chapter</option>
            <option value="topic">By topic</option>
          </select>
          {scopeType && (
            <select className="rounded-md border border-line bg-white px-2 py-2" value={scopeKey} onChange={(e) => setScopeKey(e.target.value)} aria-label={`Which ${scopeType}`}>
              <option value="">Every {scopeType}</option>
              {keys.map(([k, label]) => <option key={k} value={k}>{label}</option>)}
            </select>
          )}
          <input className="w-44 rounded-md border border-line px-2 py-2" placeholder="Search words" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search words" />
          <span className="text-slate-500">{shown.length} word{shown.length === 1 ? "" : "s"}</span>
        </div>
        <ErrorNote message={error} />
        {!all ? <Busy label="Loading your words…" /> : shown.length === 0 ? <Empty>No words yet. Tap a word in the Read tab, or add one above.</Empty> : (
          grouped.map(([label, entries]) => (
            <section key={label} className="mb-4">
              <h3 className="mb-1 text-sm font-semibold text-slate-600">{label}</h3>
              <ul className="divide-y divide-line">
                {entries.map((e) => (
                  <li key={e.id} className="py-2 text-sm">
                    {editing === e.id ? (
                      <div className="space-y-2">
                        <p className="font-medium">{e.term}</p>
                        <input className={inputCls} value={draft.meaning} onChange={(x) => setDraft({ ...draft, meaning: x.target.value })} aria-label="Meaning" />
                        <input className={inputCls} value={draft.own} placeholder="In your own language" onChange={(x) => setDraft({ ...draft, own: x.target.value })} aria-label="Meaning in your language" />
                        <input className={inputCls} value={draft.example} placeholder="Example" onChange={(x) => setDraft({ ...draft, example: x.target.value })} aria-label="Example" />
                        <div className="flex gap-2">
                          <Btn onClick={() => run(async () => { await send("PATCH", `/api/dictionary/${e.id}`, { meaning: draft.meaning, ownLanguageMeaning: draft.own, example: draft.example }); setEditing(null); })}>Save</Btn>
                          <Btn variant="ghost" onClick={() => setEditing(null)}>Cancel</Btn>
                        </div>
                      </div>
                    ) : (
                      <div className="flex items-start justify-between gap-3">
                        <div>
                          <p className="font-medium">{e.term} <span className="ml-1"><PronounceButtons text={e.term} compact /></span> {e.source !== "student" && <Pill>{e.source}</Pill>}</p>
                          <p className="text-slate-700">{e.meaning}</p>
                          {e.ownLanguageMeaning && <p className="text-accent-deep">{e.ownLanguageMeaning}</p>}
                          {e.example && <p className="text-slate-500">“{e.example}”</p>}
                        </div>
                        <div className="flex shrink-0 gap-3 text-xs">
                          <button className="text-accent underline" onClick={() => { setEditing(e.id); setDraft({ meaning: e.meaning, own: e.ownLanguageMeaning, example: e.example }); }}>Edit</button>
                          <button className="text-red-700 underline" onClick={() => run(() => send("DELETE", `/api/dictionary/${e.id}`))}>Delete</button>
                        </div>
                      </div>
                    )}
                  </li>
                ))}
              </ul>
            </section>
          ))
        )}
      </Card>
    </>
  );
}
