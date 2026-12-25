"use client";
import { useEffect, useMemo, useState } from "react";
import { api, post, type PassageSummary, type User } from "@/lib/client";
import { Btn, Busy, Card, Empty, ErrorNote, inputCls } from "./ui";

type ClassRow = { id: string; name: string; joinCode?: string; teacher?: string | null; section?: string | null };

export default function PassageLibrary({ user, passages, onChanged, onOpen }: { user: User; passages: PassageSummary[]; onChanged: (selectId?: string) => void; onOpen: (id: string) => void }) {
  const isTeacher = user.role === "teacher";
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [classIds, setClassIds] = useState<string[]>([]);
  const [notice, setNotice] = useState<string | null>(null);
  const [joinCode, setJoinCode] = useState("");
  const [busyId, setBusyId] = useState<string | null>(null);
  const [openChapterKey, setOpenChapterKey] = useState<string | null>(null);

  const subjectGroups = useMemo(() => {
    const map = new Map<string, { subject: string; chapters: { key: string; title: string; chapterNumber: number; classNumbers: string[]; passages: PassageSummary[] }[] }>();
    for (const p of passages) {
      const subject = p.syllabusScope || "Other";
      const key = `${subject}\u0000${p.chapterNumber}\u0000${p.chapterTitle}\u0000${p.classNumbers.join(",")}`;
      let sg = map.get(subject);
      if (!sg) { sg = { subject, chapters: [] }; map.set(subject, sg); }
      let g = sg.chapters.find((c) => c.key === key);
      if (g) g.passages.push(p);
      else sg.chapters.push({ key, title: p.chapterTitle, chapterNumber: p.chapterNumber, classNumbers: p.classNumbers, passages: [p] });
    }
    return [...map.values()].sort((a, b) => a.subject.localeCompare(b.subject));
  }, [passages]);

  const loadClasses = () => api<{ classes: ClassRow[] }>("/api/classes").then((r) => setClasses(r.classes)).catch(() => undefined);
  useEffect(() => {
    void loadClasses();
  }, []);

  async function join() {
    setError(null);
    setNotice(null);
    try {
      const r = await post<{ name: string; section: string }>("/api/classes/join", { code: joinCode });
      setNotice(`You joined ${r.name}${r.section ? ` (${r.section})` : ""}.`);
      setJoinCode("");
      await loadClasses();
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  async function buildHints(id: string) {
    setBusyId(id);
    setError(null);
    setNotice(null);
    try {
      await post(`/api/passages/${id}/hints`, {});
      setNotice("Hints are ready.");
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusyId(null);
    }
  }

  const SUBJECT_SUGGESTIONS = ["Biology 11", "Chemistry 11"];
  const TOPIC_SUGGESTIONS: Record<string, string[]> = {
    "Biology 11": ["Photosynthesis", "Cellular respiration", "Cell structure", "Genetics"],
    "Chemistry 11": ["Atomic structure", "Chemical bonding", "Thermodynamics"],
  };
  const [syllabusScope, setSyllabusScope] = useState("");
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterOrder, setChapterOrder] = useState(1);
  const [sectionOrder, setSectionOrder] = useState(1);
  const [title, setTitle] = useState("");
  const [rawText, setRawText] = useState("");
  const [image, setImage] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  function onFile(file?: File) {
    setImage(undefined);
    if (!file) return;
    if (file.size > 1_400_000) {
      setError("That image is over 1.4 MB. Use a smaller figure.");
      return;
    }
    const r = new FileReader();
    r.onload = () => setImage(String(r.result));
    r.readAsDataURL(file);
  }

  async function submit() {
    setBusy(true);
    setError(null);
    try {
      const r = await post<{ passageId: string; warning?: string }>("/api/passages", { chapterTitle, syllabusScope, chapterOrder, sectionOrder, title, rawText, imageDataUrl: image, classIds: isTeacher && classIds.length ? classIds : undefined });
      setNotice(r.warning ?? "Passage added.");
      setRawText("");
      setTitle("");
      setImage(undefined);
      onChanged(r.passageId);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const ready = chapterTitle.trim().length >= 2 && syllabusScope.trim().length >= 2 && rawText.trim().length >= 80;

  return (
    <>
      {isTeacher && (
      <Card title="Add a passage">
        <p className="mb-4 text-sm text-slate-600">Paste a section of your textbook or notes. The app splits it into ideas, prepares hints, and keeps the text for checking your work.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          <Field label="Subject">
            <input className={inputCls} list="subject-suggestions" value={syllabusScope} onChange={(e) => setSyllabusScope(e.target.value)} placeholder="e.g. Biology 11" />
            <datalist id="subject-suggestions">
              {SUBJECT_SUGGESTIONS.map((s) => <option key={s} value={s} />)}
            </datalist>
          </Field>
          <Field label="Topic">
            <input className={inputCls} list="topic-suggestions" value={chapterTitle} onChange={(e) => setChapterTitle(e.target.value)} placeholder="e.g. Photosynthesis" />
            <datalist id="topic-suggestions">
              {(TOPIC_SUGGESTIONS[syllabusScope] ?? Object.values(TOPIC_SUGGESTIONS).flat()).map((t) => <option key={t} value={t} />)}
            </datalist>
          </Field>
          <Field label="Chapter number">
            <input type="number" min={0} className={inputCls} value={chapterOrder} onChange={(e) => setChapterOrder(Number(e.target.value))} />
          </Field>
          <Field label="Section number">
            <input type="number" min={0} className={inputCls} value={sectionOrder} onChange={(e) => setSectionOrder(Number(e.target.value))} />
          </Field>
        </div>
        <div className="mt-3 space-y-3">
          <Field label="Section title (optional)">
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="The light reactions" />
          </Field>
          <Field label="Passage text" hint={`${rawText.length} characters. At least 80.`}>
            <textarea className={inputCls} rows={9} value={rawText} onChange={(e) => setRawText(e.target.value)} />
          </Field>
          <Field label="Figure from your book (optional)" hint="Shown as a paid hint during practice and when you blank out.">
            <input type="file" accept="image/png,image/jpeg,image/webp,image/gif" onChange={(e) => onFile(e.target.files?.[0])} className="text-sm" />
          </Field>
        </div>
        {isTeacher && classes.length > 0 && (
          <fieldset className="mt-3">
            <legend className="mb-1 text-sm font-medium">Assign to classes (optional)</legend>
            <div className="flex flex-wrap gap-3 text-sm">
              {classes.map((c) => (
                <label key={c.id} className="flex items-center gap-2">
                  <input type="checkbox" checked={classIds.includes(c.id)} onChange={(e) => setClassIds((cur) => (e.target.checked ? [...cur, c.id] : cur.filter((x) => x !== c.id)))} />
                  {c.name}
                </label>
              ))}
            </div>
          </fieldset>
        )}
        <div className="mt-4 space-y-2">
          <ErrorNote message={error} />
          {notice && <p className="text-sm text-accent-deep">{notice}</p>}
          {busy && <Busy label="Finding the ideas, embedding them and building hints. This can take a minute on a local model." />}
          <Btn onClick={submit} disabled={!ready || busy}>
            Add passage
          </Btn>
        </div>
      </Card>
      )}

      {!isTeacher && (
        <Card title="Join a section">
          <div className="flex flex-wrap items-center gap-2">
            <input className={`${inputCls} max-w-[10rem] uppercase`} value={joinCode} maxLength={12} placeholder="Section code" onChange={(e) => setJoinCode(e.target.value.toUpperCase())} aria-label="Section code" />
            <Btn onClick={join} disabled={joinCode.trim().length < 4 || classes.length > 0}>
              Join
            </Btn>
          </div>
          {classes.length > 0 ? (
            <p className="mt-2 text-sm text-slate-600">Your class: {classes.map((c) => `${c.name}${c.section ? ` (${c.section})` : ""}${c.teacher ? ` — ${c.teacher}` : ""}`).join(", ")}</p>
          ) : (
            <p className="mt-1 text-xs text-slate-500">Use the code your teacher gives you for your section. You can join one class at a time.</p>
          )}
          {classes.length > 0 && <p className="mt-1 text-xs text-slate-500">You can be in one class at a time. Ask your teacher/admin to remove you if you need to switch.</p>}
        </Card>
      )}

      <Card title={isTeacher ? "Your passages" : "Passages you can study"}>
        {subjectGroups.length === 0 ? (
          <Empty>Nothing here yet. Add your first passage above.</Empty>
        ) : (
          <div className="space-y-6">
            {subjectGroups.map((sg) => (
              <section key={sg.subject}>
                <h3 className="mb-2 text-xs font-semibold uppercase tracking-[0.14em] text-slate-500">{sg.subject}</h3>
                <div className="space-y-2">
                  {sg.chapters.map((g) => {
                    const open = openChapterKey === g.key;
                    const label = [g.classNumbers.map((n) => `Class ${n}`).join(", "), g.chapterNumber > 0 ? `Chapter ${g.chapterNumber}` : "", g.title].filter(Boolean).join(" · ");
                    return (
                      <div key={g.key} className="rounded-lg border border-line bg-white">
                        <button
                          type="button"
                          onClick={() => setOpenChapterKey((cur) => cur === g.key ? null : g.key)}
                          aria-expanded={open}
                          className="flex w-full items-center justify-between gap-3 rounded-lg px-4 py-2.5 text-left hover:bg-desk"
                        >
                          <span className="font-medium">
                            {label}
                            <span className="ml-2 text-xs font-normal text-slate-500">{g.passages.length} passage{g.passages.length === 1 ? "" : "s"}</span>
                          </span>
                          <span className="text-xs text-slate-400">{open ? "−" : "+"}</span>
                        </button>
                        {open && (
                          <ul className="divide-y divide-line border-t border-line">
                            {g.passages.map((p) => (
                              <li key={p.id} className="flex items-center justify-between gap-3 py-3 px-4">
                                <div>
                                  <p className="font-medium">
                                    {p.title || `Section ${p.sectionOrder}`}
                                    {!p.title && <span className="font-normal text-slate-600"> · {p.chapterTitle}</span>}
                                  </p>
                                  <p className="text-sm text-slate-500">
                                    {p.nodeCount} ideas{!isTeacher && <> · cycle {p.currentCycle} of 4</>}
                                    {p.ownedByMe && !p.hintsReady && " · hints not ready"}
                                    {isTeacher && (p.classes.length ? ` · assigned to ${p.classes.join(", ")}` : " · not assigned yet")}
                                  </p>
                                </div>
                                <div className="flex shrink-0 flex-col items-end gap-1.5">
                                  {!isTeacher && (
                                    <Btn variant="ghost" onClick={() => onOpen(p.id)}>
                                      Write questions
                                    </Btn>
                                  )}
                                  {p.ownedByMe && !p.hintsReady && (
                                    <Btn variant="warn" onClick={() => buildHints(p.id)} disabled={busyId === p.id}>
                                      {busyId === p.id ? "Building hints..." : "Build hints"}
                                    </Btn>
                                  )}
                                </div>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    );
                  })}
                </div>
              </section>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}

function Field({ label, hint, children }: { label: string; hint?: string; children: React.ReactNode }) {
  return (
    <label className="block">
      <span className="mb-1 block text-sm font-medium">{label}</span>
      {children}
      {hint && <span className="mt-1 block text-xs text-slate-500">{hint}</span>}
    </label>
  );
}
