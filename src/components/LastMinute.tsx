"use client";
import { useCallback, useEffect, useState } from "react";
import { api, pct, post } from "@/lib/client";
import { Btn, Busy, Card, Empty, ErrorNote, inputCls, Pill } from "./ui";

type Item = {
  paragraphId: string; passageId: string; passageTitle: string; chapterTitle: string; text: string; why: string[]; confusionId: string | null; note: string | null;
  answers: string[]; videos: { title: string; url: string; textSolution: string; startSec: number | null; endSec: number | null }[]; words: { term: string; meaning: string; ownLanguageMeaning: string }[];
};
type Data = { scopes: { subjects: string[]; chapters: { id: string; title: string; subject: string }[] }; items: Item[] };

/** Top 10, 20 or 50 doubts for last-minute revision, for one chapter or a whole subject. */
export default function LastMinute() {
  const [scope, setScope] = useState<"subject" | "chapter">("subject");
  const [key, setKey] = useState("");
  const [limit, setLimit] = useState("10");
  const [subject, setSubject] = useState("");
  const [d, setD] = useState<Data | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams({ scope, limit });
      if (key) qs.set("key", key);
      setD(await api<Data>(`/api/last-minute?${qs}`));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [scope, key, limit]);
  useEffect(() => {
    void load();
  }, [load]);

  const chapters = (d?.scopes.chapters ?? []).filter((c) => !subject || c.subject === subject);

  function download() {
    if (!d) return;
    const lines = d.items.map((it, i) => `${i + 1}. [${it.chapterTitle}] ${it.text}\n${it.note ? `   My doubt: ${it.note}\n` : ""}${it.answers.map((a) => `   Answer: ${a}`).join("\n")}${it.answers.length ? "\n" : ""}${it.videos.map((v) => `   Video: ${v.title} ${v.url}\n   ${v.textSolution.replace(/\n/g, "\n   ")}`).join("\n")}`);
    const blob = new Blob([`Last-minute doubts (${scope}${key ? "" : ", all"}, top ${limit})\n\n${lines.join("\n\n")}\n`], { type: "text/plain" });
    const a = document.createElement("a");
    a.href = URL.createObjectURL(blob);
    a.download = "last-minute-doubts.txt";
    a.click();
    URL.revokeObjectURL(a.href);
  }

  return (
    <>
      <Card title="Last-minute doubts">
        <p className="mb-3 text-sm text-slate-600">The paragraphs most worth a final look: ones you flagged, ones many classmates are stuck on, and ones your teacher marked important, weakest first.</p>
        <div className="flex flex-wrap items-center gap-2 text-sm">
          <select className="rounded-md border border-line bg-white px-2 py-2" value={scope} onChange={(e) => { setScope(e.target.value as typeof scope); setKey(""); setSubject(""); }} aria-label="Scope"><option value="subject">By subject</option><option value="chapter">By chapter</option></select>
          {scope === "subject" ? (
            <select className="rounded-md border border-line bg-white px-2 py-2" value={key} onChange={(e) => setKey(e.target.value)} aria-label="Subject"><option value="">All subjects</option>{d?.scopes.subjects.map((s) => <option key={s} value={s}>{s}</option>)}</select>
          ) : (
            <>
              <select className="rounded-md border border-line bg-white px-2 py-2" value={subject} onChange={(e) => { setSubject(e.target.value); setKey(""); }} aria-label="Subject filter"><option value="">Any subject</option>{d?.scopes.subjects.map((s) => <option key={s} value={s}>{s}</option>)}</select>
              <select className="rounded-md border border-line bg-white px-2 py-2" value={key} onChange={(e) => setKey(e.target.value)} aria-label="Chapter"><option value="">All chapters</option>{chapters.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
            </>
          )}
          <select className="rounded-md border border-line bg-white px-2 py-2" value={limit} onChange={(e) => setLimit(e.target.value)} aria-label="How many"><option value="10">Top 10 (15 minutes)</option><option value="20">Top 20</option><option value="50">Top 50 (a full evening)</option></select>
          <Btn variant="ghost" onClick={download} disabled={!d?.items.length}>Download</Btn>
          <Btn variant="ghost" onClick={() => window.print()} disabled={!d?.items.length}>Print</Btn>
        </div>
        <div className="mt-2"><ErrorNote message={error} /></div>
      </Card>

      {!d ? <Busy label="Finding your top doubts…" /> : d.items.length === 0 ? <Empty>Nothing to review. Flag paragraphs with “Add to confusion” while you read and they will be ranked here.</Empty> : (
        <ol className="space-y-3">
          {d.items.map((it, i) => (
            <li key={it.paragraphId}><DoubtItem n={i + 1} it={it} open={open === it.paragraphId} onToggle={() => setOpen(open === it.paragraphId ? null : it.paragraphId)} onChanged={load} /></li>
          ))}
        </ol>
      )}
    </>
  );
}

function DoubtItem({ n, it, open, onToggle, onChanged }: { n: number; it: Item; open: boolean; onToggle: () => void; onChanged: () => void }) {
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [res, setRes] = useState<{ score: number; feedback: string; resolvedConfusion: boolean } | null>(null);
  const [error, setError] = useState<string | null>(null);
  async function check() {
    setBusy(true);
    setError(null);
    try {
      const r = await post<{ score: number; feedback: string; resolvedConfusion: boolean }>("/api/critique", { paragraphId: it.paragraphId, text });
      setRes(r);
      if (r.resolvedConfusion) onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }
  return (
    <Card>
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-xs text-slate-500">{n}. {it.chapterTitle}{it.passageTitle !== it.chapterTitle && ` · ${it.passageTitle}`}</p>
          <p className="mt-0.5 flex flex-wrap gap-1.5">{it.why.map((w) => <Pill key={w} tone="warn">{w}</Pill>)}</p>
          <p className="mt-1 max-w-prose text-[15px] leading-7">{it.text}</p>
        </div>
        <Btn variant="ghost" onClick={onToggle}>{open ? "Hide" : "Revise"}</Btn>
      </div>
      {open && (
        <div className="mt-3 space-y-3 text-sm">
          {it.note && <p><span className="font-medium">My doubt:</span> {it.note}</p>}
          {it.answers.map((a, k) => <p key={k} className="rounded-md bg-accent-soft p-2"><span className="font-medium">Answer:</span> {a}</p>)}
          {it.words.length > 0 && <p><span className="font-medium">My words:</span> {it.words.map((w) => `${w.term} = ${w.meaning}${w.ownLanguageMeaning ? ` (${w.ownLanguageMeaning})` : ""}`).join("; ")}</p>}
          {it.videos.map((v) => (
            <div key={v.url} className="rounded-md bg-desk p-2">
              <a className="font-medium text-accent underline underline-offset-2" href={v.url} target="_blank" rel="noopener noreferrer">{v.title}</a>
              <p className="mt-1 whitespace-pre-wrap text-slate-700">{v.textSolution}</p>
            </div>
          ))}
          <div>
            <p className="mb-1 font-medium">Check yourself: say it in your own words</p>
            <textarea className={inputCls} rows={3} value={text} onChange={(e) => setText(e.target.value)} aria-label="Your version" />
            <ErrorNote message={error} />
            <div className="mt-1 flex items-center gap-3"><Btn onClick={check} disabled={busy || text.trim().length < 20}>{busy ? "Checking…" : "Check"}</Btn>{res && <span><Pill tone={res.score >= 0.6 ? "good" : "warn"}>{pct(res.score)}</Pill> {res.feedback} {res.resolvedConfusion && "Doubt cleared."}</span>}</div>
          </div>
        </div>
      )}
    </Card>
  );
}
