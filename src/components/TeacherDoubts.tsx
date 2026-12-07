"use client";
import { useCallback, useEffect, useState } from "react";
import { api, post } from "@/lib/client";
import { Btn, Busy, Card, Empty, ErrorNote, inputCls, Pill } from "./ui";

type Doubt = {
  id: string; student: string; note: string; status: string; at: string; passageTitle: string; chapterTitle: string; flaggedBy: number;
  paragraph: { id: string; text: string; important: boolean };
  replies: { id: string; body: string; shareWithClass: boolean; fromTeacher: boolean; at: string }[];
};

/** Doubts students chose to share. Replies can be kept private or shared with the class as a question-and-answer. */
export default function TeacherDoubts() {
  const [list, setList] = useState<Doubt[] | null>(null);
  const [reply, setReply] = useState<Record<string, string>>({});
  const [share, setShare] = useState<Record<string, boolean>>({});
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setList((await api<{ doubts: Doubt[] }>("/api/doubts/inbox")).doubts);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const send = (m: string, u: string, b: unknown) => api<unknown>(u, { method: m, headers: { "Content-Type": "application/json" }, body: JSON.stringify(b) });
  async function run(fn: () => Promise<unknown>) {
    setError(null);
    try {
      await fn();
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!list) return error ? <ErrorNote message={error} /> : <Busy label="Loading doubts…" />;
  return (
    <>
      <Card title="Student doubts">
        <p className="text-sm text-slate-600">You see only doubts students chose to share. “Flagged by” counts everyone who marked the paragraph as confusing, without names. Mark a paragraph important to push it up students' last-minute lists.</p>
        <ErrorNote message={error} />
      </Card>
      {list.length === 0 ? <Empty>No shared doubts yet.</Empty> : list.map((d) => (
        <Card key={d.id}>
          <p className="mb-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
            {d.student} · {d.chapterTitle}{d.passageTitle !== d.chapterTitle && ` · ${d.passageTitle}`} · {new Date(d.at).toLocaleDateString()}
            <Pill tone={d.status === "open" ? "warn" : "good"}>{d.status}</Pill>
            <Pill>{d.flaggedBy} flagged</Pill>
            {d.paragraph.important && <Pill tone="warn">important</Pill>}
          </p>
          <p className="max-w-prose rounded-md bg-desk p-3 text-[15px] leading-7">{d.paragraph.text}</p>
          {d.note && <p className="mt-2 text-sm"><span className="font-medium">Their doubt:</span> {d.note}</p>}
          <div className="mt-2 space-y-1.5 text-sm">
            {d.replies.map((r) => <p key={r.id} className={`rounded-md p-2 ${r.fromTeacher ? "bg-accent-soft" : "bg-white border border-line"}`}><span className="font-medium">{r.fromTeacher ? "You" : d.student}:</span> {r.body} {r.shareWithClass && <Pill tone="good">shared with class</Pill>}</p>)}
          </div>
          <div className="mt-2 space-y-2">
            <textarea className={inputCls} rows={2} placeholder="Write a reply" value={reply[d.id] ?? ""} onChange={(e) => setReply({ ...reply, [d.id]: e.target.value })} aria-label={`Reply to ${d.student}`} />
            <div className="flex flex-wrap items-center gap-3 text-sm">
              <label className="flex items-center gap-1.5"><input type="checkbox" checked={share[d.id] ?? false} onChange={(e) => setShare({ ...share, [d.id]: e.target.checked })} /> Share this answer with the class (without the student's name)</label>
              <Btn disabled={!(reply[d.id] ?? "").trim()} onClick={() => run(async () => { await post(`/api/doubts/${d.id}/replies`, { body: reply[d.id], shareWithClass: share[d.id] ?? false }); setReply({ ...reply, [d.id]: "" }); })}>Send reply</Btn>
              <Btn variant="ghost" onClick={() => run(() => send("PATCH", `/api/doubts/${d.id}`, { resolved: d.status === "open" }))}>{d.status === "open" ? "Mark resolved" : "Reopen"}</Btn>
              <Btn variant="ghost" onClick={() => run(() => send("PATCH", `/api/paragraphs/${d.paragraph.id}`, { important: !d.paragraph.important }))}>{d.paragraph.important ? "Unmark important" : "Mark paragraph important"}</Btn>
            </div>
          </div>
        </Card>
      ))}
    </>
  );
}
