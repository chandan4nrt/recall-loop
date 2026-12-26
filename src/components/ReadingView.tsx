"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api, pct, post, type PassageSummary, type User } from "@/lib/client";
import { htmlToPlainText } from "@/lib/paragraphs";
import { PronounceButtons, VoicePicker } from "./Pronounce";
import ResourceForm from "./ResourceForm";
import { Btn, Busy, Card, ErrorNote, inputCls, Pill } from "./ui";

type Tag = { tag: string; source: string };
type Para = {
  id: string;
  idx: number;
  text: string;
  important: boolean;
  tags: Tag[];
  confusion: { id: string; note: string; status: string; shared: boolean } | null;
  doubtsCount: number;
  classmatesFlagged: number;
  commentCount: number;
  alsoIn: { passageId: string; title: string; chapterTitle: string; tag: string }[];
  coverage: { covered: string[]; missed: string[]; comprehensiveQuestionId: string | null } | null;
};
type Data = { passage: { id: string; title: string; chapterTitle: string; syllabusScope: string }; isOwner: boolean; paragraphs: Para[] };

const fmtTime = (s: number | null) => (s === null ? "" : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`);

export default function ReadingView({ passage, user }: { passage: PassageSummary; user: User }) {
  const [data, setData] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [single, setSingle] = useState(false);
  const [cur, setCur] = useState(0);

  const load = useCallback(async () => {
    try {
      setData(await api<Data>(`/api/paragraphs?passageId=${passage.id}`));
    } catch (e) {
      setError((e as Error).message);
    }
  }, [passage.id]);
  useEffect(() => {
    void load();
  }, [load]);

  if (error) return <ErrorNote message={error} />;
  if (!data) return <Busy label="Preparing the paragraphs, word meanings and topic tags. The first time can take a minute." />;
  const shown = single ? data.paragraphs.slice(cur, cur + 1) : data.paragraphs;

  return (
    <>
      <Card
        title={data.passage.title || data.passage.chapterTitle}
        action={
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={single} onChange={(e) => { setSingle(e.target.checked); setCur(0); }} />
            One paragraph at a time
          </label>
        }
      >
        <p className="text-sm text-slate-600">Tap any word for its meaning. Use Listen and Slow to hear a paragraph, with each word lit as it is spoken.</p>
        <div className="mt-2">
          <VoicePicker />
        </div>
      </Card>

      {shown.map((p) => (
        <ParagraphCard key={p.id} para={p} total={data.paragraphs.length} passage={passage} user={user} isOwner={data.isOwner} tagsInPassage={[...new Set(data.paragraphs.flatMap((x) => x.tags.map((t) => t.tag)))]} onChanged={load} />
      ))}

      {single && (
        <div className="flex justify-between">
          <Btn variant="ghost" disabled={cur === 0} onClick={() => setCur((c) => c - 1)}>Previous paragraph</Btn>
          <span className="self-center text-sm text-slate-600">{cur + 1} of {data.paragraphs.length}</span>
          <Btn disabled={cur >= data.paragraphs.length - 1} onClick={() => setCur((c) => c + 1)}>Next paragraph</Btn>
        </div>
      )}
    </>
  );
}

function ParagraphCard({ para, total, passage, user, isOwner, tagsInPassage, onChanged }: { para: Para; total: number; passage: PassageSummary; user: User; isOwner: boolean; tagsInPassage: string[]; onChanged: () => void }) {
  const isStudent = user.role === "student";
  const [panel, setPanel] = useState<"doubts" | "critique" | "comments" | null>(null);
  const [word, setWord] = useState<string | null>(null);
  const [range, setRange] = useState<[number, number] | null>(null);
  const [newTag, setNewTag] = useState("");
  const [error, setError] = useState<string | null>(null);
  const plain = useMemo(() => htmlToPlainText(para.text), [para.text]);

  const tokens = useMemo(() => {
    const out: { t: string; s: number; e: number; word: boolean }[] = [];
    let pos = 0;
    for (const part of plain.split(/(\s+)/)) {
      if (part) out.push({ t: part, s: pos, e: pos + part.length, word: /\S/.test(part) });
      pos += part.length;
    }
    return out;
  }, [plain]);

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const j = (method: string, url: string, body?: unknown) => api<unknown>(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });
  const flagged = para.confusion && para.confusion.status === "open";
  const act = "rounded-md px-2 py-1 text-sm text-slate-700 hover:bg-desk";

  return (
    <Card>
      <p className="mb-2 flex flex-wrap items-center gap-2 text-xs text-slate-500">
        Paragraph {para.idx + 1} of {total}
        {para.important && <Pill tone="warn">Teacher marked important</Pill>}
        {flagged && <Pill tone="warn">In my confusion list</Pill>}
        {para.classmatesFlagged >= 2 && <Pill>{para.classmatesFlagged} classmates are confused here</Pill>}
      </p>

      <p className="max-w-prose font-display text-[18px] leading-8">
        {tokens.map((tk, i) =>
          tk.word ? (
            <span
              key={i}
              role="button"
              tabIndex={0}
              onClick={() => setWord(tk.t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))}
              onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && setWord(tk.t.replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, ""))}
              className={`cursor-pointer rounded-sm hover:bg-accent-soft ${range && tk.s < range[1] && tk.e > range[0] ? "bg-mark" : ""}`}
            >
              {tk.t}
            </span>
          ) : (
            <span key={i}>{tk.t}</span>
          ),
        )}
      </p>

      <div className="mt-2 flex items-center gap-2 text-sm">
        <PronounceButtons text={plain} onWord={(s, e) => setRange([s, e])} onEnd={() => setRange(null)} />
        <span className="text-slate-500">Listen at normal or slow speed</span>
      </div>

      {word && <WordPanel word={word} para={para} passage={passage} onClose={() => setWord(null)} />}

      <div className="mt-3 flex flex-wrap items-center gap-1.5 text-xs">
        <span className="text-slate-500">Tags</span>
        {para.tags.map((t) => (
          <span key={t.tag} className="inline-flex items-center gap-1 rounded-full bg-accent-soft px-2.5 py-0.5 text-accent-deep">
            {t.tag}
            {(t.source !== "ai" || isOwner) && (
              <button aria-label={`Remove tag ${t.tag}`} className="text-accent-deep/70 hover:text-accent-deep" onClick={() => run(() => j("DELETE", `/api/paragraphs/${para.id}/tags?tag=${encodeURIComponent(t.tag)}`))}>×</button>
            )}
          </span>
        ))}
        <input className="w-28 rounded-full border border-line px-2 py-0.5" placeholder="Add a tag" value={newTag} onChange={(e) => setNewTag(e.target.value)} onKeyDown={(e) => e.key === "Enter" && newTag.trim().length >= 2 && run(async () => { await post(`/api/paragraphs/${para.id}/tags`, { tag: newTag }); setNewTag(""); })} aria-label="Add a tag" list={`tags-${para.id}`} />
        <datalist id={`tags-${para.id}`}>{tagsInPassage.map((t) => <option key={t} value={t} />)}</datalist>
      </div>
      {para.alsoIn.length > 0 && (
        <p className="mt-1.5 text-xs text-slate-600">
          Also appears in: {para.alsoIn.map((a) => `${a.chapterTitle}${a.title !== a.chapterTitle ? ` (${a.title})` : ""} · ${a.tag}`).join("; ")}
        </p>
      )}

      {isStudent && para.coverage && (
        <p className="mt-2 text-sm">
          {para.coverage.comprehensiveQuestionId && <Pill tone="good">One of your questions covers this whole paragraph</Pill>}{" "}
          {para.coverage.missed.length === 0 ? (
            !para.coverage.comprehensiveQuestionId && <span className="text-slate-600">Your questions touch every point here.</span>
          ) : (
            <span className="text-amber-900">Points your questions have not covered yet: {para.coverage.missed.join(", ")}.</span>
          )}
        </p>
      )}

      <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1 border-t border-line pt-2">
        {isStudent && (
          <>
            <button className={act} onClick={() => run(() => (para.confusion ? j("DELETE", `/api/confusions/${para.confusion.id}`) : post("/api/confusions", { paragraphId: para.id })))}>
              {para.confusion ? "Remove from confusion" : "Add to confusion"}
            </button>
            {!passage.ownedByMe && (
              <button className={act} disabled={para.confusion?.shared} onClick={() => run(() => (para.confusion ? j("PATCH", `/api/confusions/${para.confusion.id}`, { shared: true }) : post("/api/confusions", { paragraphId: para.id, share: true })))}>
                {para.confusion?.shared ? "Shared with teacher" : "Share with teacher"}
              </button>
            )}
          </>
        )}
        <button className={act} aria-expanded={panel === "doubts"} onClick={() => setPanel(panel === "doubts" ? null : "doubts")}>See doubts{para.doubtsCount ? ` (${para.doubtsCount})` : ""}</button>
        {isStudent && <button className={act} aria-expanded={panel === "critique"} onClick={() => setPanel(panel === "critique" ? null : "critique")}>Critique</button>}
        <button className={act} aria-expanded={panel === "comments"} onClick={() => setPanel(panel === "comments" ? null : "comments")}>Comments{para.commentCount ? ` (${para.commentCount})` : ""}</button>
        {isOwner && <button className={act} onClick={() => run(() => j("PATCH", `/api/paragraphs/${para.id}`, { important: !para.important }))}>{para.important ? "Unmark important" : "Mark important"}</button>}
      </div>
      <ErrorNote message={error} />

      {panel === "doubts" && <DoubtsPanel para={para} passage={passage} isStudent={isStudent} tags={para.tags.map((t) => t.tag)} onChanged={onChanged} />}
      {panel === "critique" && <CritiquePanel para={para} onChanged={onChanged} />}
      {panel === "comments" && <CommentsPanel para={para} onChanged={onChanged} />}
    </Card>
  );
}

type Lookup = { term: string; mine: { id: string; term: string; meaning: string; ownLanguageMeaning: string; example: string; scopeType: string }[]; glossary: { term: string; meaning: string; example: string; source: string } | null };

function WordPanel({ word, para, passage, onClose }: { word: string; para: Para; passage: PassageSummary; onClose: () => void }) {
  const [look, setLook] = useState<Lookup | null>(null);
  const [meaning, setMeaning] = useState("");
  const [own, setOwn] = useState("");
  const [scope, setScope] = useState<"chapter" | "subject" | "topic">("chapter");
  const [topic, setTopic] = useState(para.tags[0]?.tag ?? "");
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    setLook(null);
    setMeaning("");
    setOwn("");
    api<Lookup>(`/api/dictionary/lookup?passageId=${passage.id}&paragraphId=${para.id}&word=${encodeURIComponent(word)}`).then((r) => {
      setLook(r);
      setMeaning(r.mine[0]?.meaning ?? "");
      setOwn(r.mine[0]?.ownLanguageMeaning ?? "");
    }).catch((e) => setError((e as Error).message));
  }, [word, para.id, passage.id]);

  async function explain() {
    setBusy(true);
    setError(null);
    try {
      const r = await post<{ meaning: string }>("/api/dictionary/define", { passageId: passage.id, paragraphId: para.id, word });
      setMeaning(r.meaning);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  async function save() {
    setError(null);
    try {
      await post("/api/dictionary", { passageId: passage.id, term: word, meaning, ownLanguageMeaning: own, scopeType: scope, topic: scope === "topic" ? topic : undefined });
      setMsg("Saved to your dictionary.");
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <div className="mt-3 rounded-md border border-line bg-desk p-3 text-sm" role="region" aria-label={`Meaning of ${word}`}>
      <div className="flex items-center justify-between gap-2">
        <p className="font-medium">{word} <span className="ml-2"><PronounceButtons text={word} compact /></span></p>
        <button className="text-slate-500 hover:text-ink" onClick={onClose} aria-label="Close word panel">Close</button>
      </div>
      {look?.glossary && <p className="mt-1 text-slate-700">In this chapter: {look.glossary.meaning}</p>}
      {look?.mine.map((m) => (
        <p key={m.id} className="mt-1 text-accent-deep">My meaning ({m.scopeType}): {m.meaning}{m.ownLanguageMeaning && ` · ${m.ownLanguageMeaning}`}</p>
      ))}
      <div className="mt-2 grid gap-2 sm:grid-cols-2">
        <input className={inputCls} placeholder="Meaning in your own words" value={meaning} onChange={(e) => setMeaning(e.target.value)} aria-label="Meaning" />
        <input className={inputCls} placeholder="Meaning in your own language (optional)" value={own} onChange={(e) => setOwn(e.target.value)} aria-label="Meaning in your language" />
      </div>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        <select className="rounded-md border border-line bg-white px-2 py-1" value={scope} onChange={(e) => setScope(e.target.value as typeof scope)} aria-label="Where to keep this word">
          <option value="chapter">This chapter</option>
          <option value="subject">Whole subject</option>
          <option value="topic">A topic</option>
        </select>
        {scope === "topic" && (
          <input className="w-32 rounded-md border border-line px-2 py-1" value={topic} onChange={(e) => setTopic(e.target.value)} list={`wt-${para.id}`} aria-label="Topic" />
        )}
        <datalist id={`wt-${para.id}`}>{para.tags.map((t) => <option key={t.tag} value={t.tag} />)}</datalist>
        <Btn onClick={explain} variant="ghost" disabled={busy}>{busy ? "Thinking…" : "Explain in context"}</Btn>
        <Btn onClick={save} disabled={!meaning.trim()}>Save word</Btn>
      </div>
      {msg && <p className="mt-1 text-accent-deep">{msg}</p>}
      <ErrorNote message={error} />
    </div>
  );
}

type Doubts = {
  teacherAvailable: boolean;
  mine: { id: string; note: string; status: string; shared: boolean; replies: { id: string; body: string; fromTeacher: boolean; author: string; at: string }[] } | null;
  classFaq: { id: string; body: string }[];
  resources: { id: string; url: string; title: string; startSec: number | null; endSec: number | null; textSolution: string; status: string; mine: boolean }[];
};

function DoubtsPanel({ para, passage, isStudent, tags, onChanged }: { para: Para; passage: PassageSummary; isStudent: boolean; tags: string[]; onChanged: () => void }) {
  const [d, setD] = useState<Doubts | null>(null);
  const [note, setNote] = useState("");
  const [reply, setReply] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [open, setOpen] = useState<string | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<Doubts>(`/api/doubts?paragraphId=${para.id}`);
      setD(r);
      setNote(r.mine?.note ?? "");
    } catch (e) {
      setError((e as Error).message);
    }
  }, [para.id]);
  useEffect(() => {
    void load();
  }, [load]);

  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      await load();
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  const send = (m: string, u: string, b?: unknown) => api<unknown>(u, { method: m, headers: { "Content-Type": "application/json" }, body: b ? JSON.stringify(b) : undefined });

  if (!d) return error ? <ErrorNote message={error} /> : <Busy label="Loading doubts…" />;
  return (
    <div className="mt-3 space-y-4 rounded-md border border-line bg-desk p-3 text-sm">
      {isStudent && (
        <div>
          <p className="mb-1 font-medium">My doubt</p>
          {d.mine ? (
            <>
              <textarea className={inputCls} rows={2} value={note} onChange={(e) => setNote(e.target.value)} placeholder="What is confusing?" aria-label="My doubt" />
              <div className="mt-1 flex flex-wrap gap-2">
                <Btn variant="ghost" onClick={() => run(() => send("PATCH", `/api/confusions/${d.mine!.id}`, { note }))}>Save note</Btn>
                {d.teacherAvailable && !d.mine.shared && <Btn variant="ghost" onClick={() => run(() => send("PATCH", `/api/confusions/${d.mine!.id}`, { shared: true }))}>Share with teacher</Btn>}
                <Btn variant="ghost" onClick={() => run(() => send("PATCH", `/api/confusions/${d.mine!.id}`, { resolved: d.mine!.status !== "resolved" }))}>{d.mine.status === "resolved" ? "Reopen" : "I understand it now"}</Btn>
              </div>
              {d.mine.shared && (
                <div className="mt-2 space-y-1.5">
                  <p className="text-xs text-slate-600">Shared with your teacher.</p>
                  {d.mine.replies.map((r) => (
                    <p key={r.id} className={`rounded-md p-2 ${r.fromTeacher ? "bg-accent-soft" : "bg-white"}`}><span className="font-medium">{r.author}:</span> {r.body}</p>
                  ))}
                  <div className="flex gap-2">
                    <input className={inputCls} value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Reply to your teacher" aria-label="Reply" />
                    <Btn disabled={!reply.trim()} onClick={() => run(async () => { await send("POST", `/api/doubts/${d.mine!.id}/replies`, { body: reply }); setReply(""); })}>Send</Btn>
                  </div>
                </div>
              )}
            </>
          ) : (
            <p className="text-slate-600">You have not flagged this paragraph. Use “Add to confusion” above.</p>
          )}
        </div>
      )}

      {d.classFaq.length > 0 && (
        <div>
          <p className="mb-1 font-medium">Teacher answers shared with the class</p>
          {d.classFaq.map((f) => <p key={f.id} className="mb-1 rounded-md bg-white p-2">{f.body}</p>)}
        </div>
      )}

      <div>
        <p className="mb-1 font-medium">Videos and text solutions</p>
        {d.resources.length === 0 && <p className="text-slate-600">No links for this topic yet.</p>}
        {d.resources.map((r) => (
          <div key={r.id} className="mb-2 rounded-md bg-white p-2">
            <p>
              <a className="font-medium text-accent underline underline-offset-2" href={r.url} target="_blank" rel="noopener noreferrer">{r.title}</a>
              {r.startSec !== null && <span className="text-slate-600"> · watch {fmtTime(r.startSec)}{r.endSec !== null && `–${fmtTime(r.endSec)}`}</span>}
              {r.status === "pending" && <span className="ml-2"><Pill tone="warn">Waiting for teacher review</Pill></span>}
            </p>
            <button className="mt-1 text-xs text-accent underline" onClick={() => setOpen(open === r.id ? null : r.id)}>{open === r.id ? "Hide" : "Show"} text solution</button>
            {open === r.id && <p className="mt-1 whitespace-pre-wrap text-slate-700">{r.textSolution}</p>}
          </div>
        ))}
        <button className="text-xs text-accent underline" onClick={() => setShowForm(!showForm)}>{showForm ? "Cancel" : "Suggest a video or link"}</button>
        {showForm && <div className="mt-2"><ResourceForm passageId={passage.id} paragraphId={para.id} tags={tags} onAdded={(s) => { setShowForm(false); setMsg(s === "approved" ? "Added." : "Sent to your teacher for review."); void load(); }} /></div>}
        {msg && <p className="mt-1 text-accent-deep">{msg}</p>}
      </div>
      <ErrorNote message={error} />
    </div>
  );
}

function CritiquePanel({ para, onChanged }: { para: Para; onChanged: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [res, setRes] = useState<{ score: number; kept: string[]; missed: string[]; misconceptions: { statement: string; correction: string }[]; feedback: string; resolvedConfusion: boolean } | null>(null);
  async function submit() {
    setBusy(true);
    setError(null);
    try {
      setRes(await post("/api/critique", { paragraphId: para.id, text }));
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="mt-3 space-y-2 rounded-md border border-line bg-desk p-3 text-sm">
      <p className="font-medium">Say it in your own words</p>
      <textarea className={inputCls} rows={4} value={text} onChange={(e) => setText(e.target.value)} placeholder="Write this paragraph again without looking, in your own words." aria-label="Your version" />
      <ErrorNote message={error} />
      <Btn onClick={submit} disabled={busy || text.trim().length < 20}>{busy ? "Checking against the text…" : "Check my version"}</Btn>
      {res && (
        <div className="space-y-1">
          <p><Pill tone={res.score >= 0.6 ? "good" : "warn"}>{pct(res.score)}</Pill> {res.feedback}</p>
          {res.resolvedConfusion && <p className="text-accent-deep">Nice. Your confusion on this paragraph is cleared.</p>}
          {res.kept.length > 0 && <p className="text-accent-deep">You kept: {res.kept.join("; ")}</p>}
          {res.missed.length > 0 && <p className="text-amber-900">You left out: {res.missed.join("; ")}</p>}
          {res.misconceptions.map((m, i) => <p key={i} className="rounded-md bg-red-50 p-2">You wrote: {m.statement}. The passage says: {m.correction}</p>)}
        </div>
      )}
    </div>
  );
}

type Comment = { id: string; body: string; hidden: boolean; pinned: boolean; at: string; author: string; fromTeacher: boolean; mine: boolean };

function CommentsPanel({ para, onChanged }: { para: Para; onChanged: () => void }) {
  const [list, setList] = useState<Comment[] | null>(null);
  const [canModerate, setCanModerate] = useState(false);
  const [body, setBody] = useState("");
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await api<{ comments: Comment[]; canModerate: boolean }>(`/api/comments?paragraphId=${para.id}`);
      setList(r.comments);
      setCanModerate(r.canModerate);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [para.id]);
  useEffect(() => {
    void load();
  }, [load]);
  const patch = async (id: string, b: object) => {
    try {
      await api(`/api/comments/${id}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
      await load();
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
  };
  if (!list) return error ? <ErrorNote message={error} /> : <Busy label="Loading comments…" />;
  return (
    <div className="mt-3 space-y-2 rounded-md border border-line bg-desk p-3 text-sm">
      {list.length === 0 && <p className="text-slate-600">No comments yet. Ask the class a question or share a tip.</p>}
      {list.map((c) => (
        <div key={c.id} className={`rounded-md bg-white p-2 ${c.hidden ? "opacity-60" : ""}`}>
          <p><span className="font-medium">{c.author}</span>{c.fromTeacher && <span className="ml-1"><Pill tone="good">Teacher</Pill></span>}{c.pinned && <span className="ml-1"><Pill>Pinned</Pill></span>}{c.hidden && <span className="ml-1"><Pill tone="warn">Hidden</Pill></span>}</p>
          <p className="mt-0.5">{c.body}</p>
          <p className="mt-1 flex gap-3 text-xs">
            {canModerate && <button className="text-accent underline" onClick={() => patch(c.id, { pinned: !c.pinned })}>{c.pinned ? "Unpin" : "Pin"}</button>}
            {(canModerate || c.mine) && <button className="text-accent underline" onClick={() => patch(c.id, { hidden: !c.hidden })}>{c.hidden ? "Show" : "Hide"}</button>}
          </p>
        </div>
      ))}
      <div className="flex gap-2">
        <input className={inputCls} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Write a comment" aria-label="Comment" maxLength={800} />
        <Btn disabled={!body.trim()} onClick={async () => { try { await post("/api/comments", { paragraphId: para.id, body }); setBody(""); await load(); onChanged(); } catch (e) { setError((e as Error).message); } }}>Post</Btn>
      </div>
      <ErrorNote message={error} />
    </div>
  );
}
