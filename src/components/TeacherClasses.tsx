"use client";
import { useCallback, useEffect, useState } from "react";
import { api, pct, post } from "@/lib/client";
import { DEFAULT_PENALTIES, marksFraction, type PenaltyConfig } from "@/lib/hints";
import SectionManager from "./SectionManager";
import { Btn, Busy, Card, Empty, ErrorNote, inputCls, Pill } from "./ui";

type ClassRow = { id: string; name: string; joinCode: string; students: number; passages: number };
type Detail = {
  id: string;
  name: string;
  joinCode: string;
  hintPenalties: PenaltyConfig;
  quizDays: number;
  quizRecipe: { title: number; rearrange: number; objective: number; subjective: number };
  streakPenaltyEnabled: boolean;
  cameraCheck: boolean;
  allowCameraCheck: boolean;
  integrity: { quizId: string; title: string; student: string; completedAt: string | null; tabAway: number; faceMissing: number; multipleFaces: number; cameraBlocked: number; cameraDeclined: number }[];
  passages: { id: string; title: string; chapterTitle: string; hintsReady: boolean; studentsStarted: number; avgMastery: number | null }[];
  availablePassages: { id: string; title: string; chapterTitle: string }[];
  students: { id: string; name: string; email: string; avgMastery: number | null; dueCount: number; blindSpots: number; avgHintLevel: number | null; answers: number; lastActive: string | null }[];
};

const send = (method: string, url: string, body?: unknown) =>
  api<unknown>(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });

export default function TeacherClasses() {
  const [classes, setClasses] = useState<ClassRow[]>([]);
  const [selected, setSelected] = useState<string | null>(null);
  const [name, setName] = useState("");
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<{ classes: ClassRow[] }>("/api/classes");
      setClasses(r.classes);
      setSelected((cur) => (cur && r.classes.some((c) => c.id === cur) ? cur : (r.classes[0]?.id ?? null)));
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  async function create() {
    setError(null);
    try {
      const r = await post<{ id: string }>("/api/classes", { name });
      setName("");
      await load();
      setSelected(r.id);
    } catch (e) {
      setError((e as Error).message);
    }
  }

  return (
    <>
      <Card title="Your classes">
        <div className="flex flex-wrap items-center gap-2">
          <input className={`${inputCls} max-w-xs`} placeholder="New class name, e.g. Biology 11A" value={name} onChange={(e) => setName(e.target.value)} aria-label="New class name" />
          <Btn onClick={create} disabled={!name.trim()}>
            Create class
          </Btn>
        </div>
        <ErrorNote message={error} />
        {classes.length === 0 ? (
          <div className="mt-3">
            <Empty>No classes yet. Create one, then share its code with your students.</Empty>
          </div>
        ) : (
          <ul className="mt-3 flex flex-wrap gap-2">
            {classes.map((c) => (
              <li key={c.id}>
                <button onClick={() => setSelected(c.id)} aria-pressed={selected === c.id} className={`rounded-md border px-3 py-2 text-left text-sm ${selected === c.id ? "border-accent bg-accent-soft" : "border-line bg-white"}`}>
                  <span className="block font-medium">{c.name}</span>
                  <span className="text-xs text-slate-600">
                    {c.students} student{c.students === 1 ? "" : "s"} · {c.passages} passage{c.passages === 1 ? "" : "s"}
                  </span>
                </button>
              </li>
            ))}
          </ul>
        )}
      </Card>
      {selected && <ClassDetail key={selected} id={selected} onChanged={load} />}
    </>
  );
}

function ClassDetail({ id, onChanged }: { id: string; onChanged: () => void }) {
  const [d, setD] = useState<Detail | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [cfg, setCfg] = useState<PenaltyConfig>(DEFAULT_PENALTIES);
  const [assignId, setAssignId] = useState("");
  const [qd, setQd] = useState(3);
  const [recipe, setRecipe] = useState({ title: 1, rearrange: 1, objective: 4, subjective: 2 });
  const [streakOn, setStreakOn] = useState(true);
  const [cam, setCam] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);

  const load = useCallback(async () => {
    try {
      const r = await api<Detail>(`/api/classes/${id}`);
      setD(r);
      setCfg(r.hintPenalties);
      setQd(r.quizDays);
      setRecipe(r.quizRecipe);
      setStreakOn(r.streakPenaltyEnabled);
      setCam(r.cameraCheck);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [id]);
  useEffect(() => {
    void load();
  }, [load]);

  async function run(fn: () => Promise<unknown>, ok?: string) {
    setError(null);
    setNotice(null);
    try {
      await fn();
      if (ok) setNotice(ok);
      await load();
      onChanged();
    } catch (e) {
      setError((e as Error).message);
    }
  }

  if (!d) return error ? <ErrorNote message={error} /> : <Busy label="Loading class…" />;

  const setPenalty = (i: number, v: number) => setCfg((c) => ({ ...c, cumulativePct: c.cumulativePct.map((x, j) => (j === i ? v : x)) as PenaltyConfig["cumulativePct"] }));
  const invalid = cfg.cumulativePct.some((x, i, a) => i > 0 && x < a[i - 1]);

  return (
    <>
      <Card title={d.name}>
        <p className="text-sm text-slate-600">Students join with the Section A code:</p>
        <p className="mt-1 flex items-center gap-3">
          <span className="rounded-md bg-desk px-3 py-1.5 font-mono text-2xl tracking-widest">{d.joinCode}</span>
          <Btn variant="ghost" onClick={() => navigator.clipboard?.writeText(d.joinCode)}>
            Copy
          </Btn>
        </p>
        <ErrorNote message={error} />
        {notice && <p className="mt-2 text-sm text-accent-deep">{notice}</p>}
      </Card>

      <SectionManager classId={id} onChanged={load} />

      <Card title="Hint penalties">
        <p className="mb-3 text-sm text-slate-600">How much of a question's marks a student loses in total once they open each hint. Students see the cost before they open it.</p>
        <div className="grid gap-3 sm:grid-cols-5">
          {cfg.cumulativePct.map((v, i) => (
            <label key={i} className="block text-sm">
              <span className="mb-1 block font-medium">Hint {i + 1} (%)</span>
              <input type="number" min={0} max={95} className={inputCls} value={v} onChange={(e) => setPenalty(i, Number(e.target.value))} />
            </label>
          ))}
          <label className="block text-sm">
            <span className="mb-1 block font-medium">Marks floor (%)</span>
            <input type="number" min={0} max={60} className={inputCls} value={cfg.floorPct} onChange={(e) => setCfg((c) => ({ ...c, floorPct: Number(e.target.value) }))} />
          </label>
        </div>
        <p className="mt-3 text-sm text-slate-700">
          A student who opens hint 1, 2, 3, 4 keeps {[1, 2, 3, 4].map((l) => pct(marksFraction(l, cfg))).join(", ")} of the marks. They never drop below {cfg.floorPct}%.
        </p>
        {invalid && <p className="mt-2 text-sm text-red-700">Each hint must cost at least as much in total as the one before it.</p>}
        <div className="mt-3 flex gap-2">
          <Btn disabled={invalid} onClick={() => run(() => send("PATCH", `/api/classes/${id}`, { hintPenalties: cfg }), "Penalties saved. They apply from the next hint a student opens.")}>
            Save penalties
          </Btn>
          <Btn variant="ghost" onClick={() => setCfg(DEFAULT_PENALTIES)}>
            Reset to defaults
          </Btn>
        </div>
      </Card>

      <Card title="Quizzes, streaks and camera">
        <div className="space-y-4 text-sm">
          <div>
            <p className="mb-1 font-medium">Quiz schedule</p>
            <label className="flex flex-wrap items-center gap-2">First quiz comes <input type="number" min={1} max={14} className="w-16 rounded-md border border-line px-2 py-1" value={qd} onChange={(e) => setQd(Number(e.target.value))} /> days after a student's questions are accepted (day {qd + 1}).</label>
            <div className="mt-2 grid gap-2 sm:grid-cols-4">
              {([["title", "Chapter or section title"], ["rearrange", "Put in order"], ["objective", "Objective"], ["subjective", "Written"]] as const).map(([k, l]) => (
                <label key={k} className="block"><span className="mb-0.5 block">{l}</span><input type="number" min={0} max={8} className={inputCls} value={recipe[k]} onChange={(e) => setRecipe({ ...recipe, [k]: Number(e.target.value) })} /></label>
              ))}
            </div>
          </div>
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={streakOn} onChange={(e) => setStreakOn(e.target.checked)} /><span><span className="font-medium">Lower confidence when a streak breaks.</span> After missed days, confidence on the student's last finished chapter drops (10 points per missed day, up to 30) until they revise. Turn this off if it would discourage your students; streaks still count.</span></label>
          <label className="flex items-start gap-2"><input type="checkbox" className="mt-1" checked={cam} disabled={!d.allowCameraCheck} onChange={(e) => setCam(e.target.checked)} /><span><span className="font-medium">Camera check on quizzes.</span> Students are asked for consent and can decline. Checks run in their browser, nothing is recorded, and you see counts only. {!d.allowCameraCheck && <span className="text-amber-800">An administrator has not allowed camera checks for this school.</span>}</span></label>
          <Btn onClick={() => run(() => send("PATCH", `/api/classes/${id}`, { quizDays: qd, quizRecipe: recipe, streakPenaltyEnabled: streakOn, ...(d.allowCameraCheck ? { cameraCheck: cam } : {}) }), "Settings saved.")}>Save settings</Btn>
        </div>
      </Card>

      {d.integrity.length > 0 && (
        <Card title="Quiz integrity notes (for your review)">
          <p className="mb-2 text-xs text-slate-500">Counts only. No video or images exist. These notes are not proof of anything and nothing is marked down automatically.</p>
          <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-slate-600"><tr><th className="py-2 pr-3 font-medium">Student</th><th className="py-2 pr-3 font-medium">Quiz</th><th className="py-2 pr-3 font-medium">Left tab</th><th className="py-2 pr-3 font-medium">Face not in view</th><th className="py-2 pr-3 font-medium">More than one face</th><th className="py-2 pr-3 font-medium">Camera blocked</th><th className="py-2 font-medium">No camera</th></tr></thead>
            <tbody className="divide-y divide-line">{d.integrity.map((x) => <tr key={x.quizId}><td className="py-2 pr-3">{x.student}</td><td className="py-2 pr-3">{x.title}</td><td className="py-2 pr-3">{x.tabAway}</td><td className="py-2 pr-3">{x.faceMissing}</td><td className="py-2 pr-3">{x.multipleFaces}</td><td className="py-2 pr-3">{x.cameraBlocked}</td><td className="py-2">{x.cameraDeclined ? "Declined or unavailable" : "—"}</td></tr>)}</tbody></table></div>
        </Card>
      )}

      <Card title="Assigned passages">
        {d.passages.length === 0 ? (
          <Empty>No passages assigned yet.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {d.passages.map((p) => (
              <li key={p.id} className="flex items-center justify-between gap-3 py-3 text-sm">
                <div>
                  <p className="font-medium">
                    {p.chapterTitle}
                    {p.title !== p.chapterTitle && <span className="font-normal text-slate-600"> — {p.title}</span>}
                  </p>
                  <p className="text-slate-600">
                    {p.studentsStarted} started · class mastery {p.avgMastery === null ? "—" : Math.round(p.avgMastery)}
                    {!p.hintsReady && <> · <Pill tone="warn">hints not ready</Pill></>}
                  </p>
                </div>
                <Btn variant="ghost" onClick={() => run(() => send("DELETE", `/api/classes/${id}/passages?passageId=${p.id}`))}>
                  Remove
                </Btn>
              </li>
            ))}
          </ul>
        )}
        {d.availablePassages.length > 0 && (
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <select className="rounded-md border border-line bg-white px-2 py-2 text-sm" value={assignId} onChange={(e) => setAssignId(e.target.value)} aria-label="Passage to assign">
              <option value="">Choose a passage…</option>
              {d.availablePassages.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.chapterTitle}
                  {p.title !== p.chapterTitle ? ` — ${p.title}` : ""}
                </option>
              ))}
            </select>
            <Btn disabled={!assignId} onClick={() => run(async () => { await post(`/api/classes/${id}/passages`, { passageId: assignId }); setAssignId(""); }, "Assigned.")}>
              Assign
            </Btn>
          </div>
        )}
        {d.availablePassages.length === 0 && d.passages.length === 0 && <p className="mt-2 text-sm text-slate-600">Add a passage in the Passages tab first.</p>}
      </Card>

      <Card title="Students">
        {d.students.length === 0 ? (
          <Empty>Nobody has joined yet. Share the class code above.</Empty>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="text-slate-600">
                <tr>
                  <th className="py-2 pr-3 font-medium">Student</th>
                  <th className="py-2 pr-3 font-medium">Mastery</th>
                  <th className="py-2 pr-3 font-medium">Answers</th>
                  <th className="py-2 pr-3 font-medium">Due</th>
                  <th className="py-2 pr-3 font-medium">Blind spots</th>
                  <th className="py-2 pr-3 font-medium">Hint use</th>
                  <th className="py-2 pr-3 font-medium">Last active</th>
                  <th />
                </tr>
              </thead>
              <tbody className="divide-y divide-line">
                {d.students.map((s) => (
                  <tr key={s.id}>
                    <td className="py-2 pr-3">
                      <span className="block font-medium">{s.name}</span>
                      <span className="text-xs text-slate-500">{s.email}</span>
                    </td>
                    <td className="py-2 pr-3">{s.avgMastery === null ? "—" : Math.round(s.avgMastery)}</td>
                    <td className="py-2 pr-3">{s.answers}</td>
                    <td className="py-2 pr-3">{s.dueCount}</td>
                    <td className="py-2 pr-3">{s.blindSpots ? <Pill tone="warn">{s.blindSpots}</Pill> : 0}</td>
                    <td className="py-2 pr-3">{s.avgHintLevel === null ? "—" : `level ${s.avgHintLevel.toFixed(1)}`}</td>
                    <td className="py-2 pr-3">{s.lastActive ? new Date(s.lastActive).toLocaleDateString() : "—"}</td>
                    <td className="py-2 text-right">
                      <button className="text-xs text-red-700 underline" onClick={() => run(() => send("DELETE", `/api/classes/${id}/students?studentId=${s.id}`))}>
                        Remove
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        <p className="mt-3 text-xs text-slate-500">You see progress numbers only, never a student's answers or questions. Blind spots are questions a student felt very sure about that needed a second look.</p>
      </Card>

      <Card>
        {!confirmDelete ? (
          <button className="text-sm text-red-700 underline" onClick={() => setConfirmDelete(true)}>
            Delete this class
          </button>
        ) : (
          <div className="flex items-center gap-3 text-sm">
            <span>Delete {d.name}? Students keep their own progress, but lose access to its assigned passages.</span>
            <Btn
              variant="danger"
              onClick={async () => {
                setError(null);
                setNotice(null);
                try {
                  await send("DELETE", `/api/classes/${id}`);
                  onChanged(); // refresh parent list; this class detail unmounts as `selected` changes
                } catch (e) {
                  setError((e as Error).message);
                }
              }}
            >
              Yes, delete
            </Btn>
            <Btn variant="ghost" onClick={() => setConfirmDelete(false)}>
              Keep
            </Btn>
          </div>
        )}
      </Card>
    </>
  );
}
