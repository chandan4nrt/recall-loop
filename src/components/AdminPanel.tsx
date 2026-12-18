"use client";
import { Fragment, useCallback, useEffect, useState } from "react";
import { api, post, pct } from "@/lib/client";
import { DEFAULT_PENALTIES, type PenaltyConfig } from "@/lib/hints";
import { Btn, Busy, Card, Empty, ErrorNote, inputCls, Pill } from "./ui";
import BookManager from "./BookManager";
import SectionManager from "./SectionManager";

type Overview = {
  filters: { teachers: { id: string; name: string }[]; classes: { id: string; name: string; teacherId: string | null }[]; subjects: string[]; chapters: { id: string; title: string; subject: string }[] };
  totals: { students: number; teachers: number; admins: number; classes: number; passages: number };
  students: { id: string; name: string; email: string; disabled: boolean; classes: string; avgMastery: number | null; answers: number; lastActive: string | null; streak: number }[];
  passages: { id: string; title: string; chapter: string; subject: string; owner: string; nodes: number; studentsStarted: number; avgMastery: number | null }[];
};
type UserClass = { id: string; name: string };
type UserRow = { id: string; name: string; email: string; role: "student" | "teacher" | "admin"; disabled: boolean; createdAt: string; classes: UserClass[] };
type Settings = { allowCameraCheck: boolean; defaultQuizDays: number; defaultHintPenalties: PenaltyConfig };

const send = (m: string, u: string, b?: unknown) => api<unknown>(u, { method: m, headers: { "Content-Type": "application/json" }, body: b ? JSON.stringify(b) : undefined });

export default function AdminPanel() {
  const [tab, setTab] = useState<"overview" | "users" | "classes" | "library" | "settings" | "audit">("overview");
  return (
    <>
      <Card title="Administration">
        <div role="tablist" className="flex flex-wrap gap-2 text-sm">
          {(["overview", "users", "classes", "library", "settings", "audit"] as const).map((t) => (
            <button key={t} role="tab" aria-selected={tab === t} onClick={() => setTab(t)} className={`rounded-md border px-3 py-1.5 capitalize ${tab === t ? "border-accent bg-accent-soft text-accent-deep" : "border-line bg-white"}`}>{t === "audit" ? "Activity log" : t === "library" ? "Books" : t}</button>
          ))}
        </div>
      </Card>
      {tab === "overview" && <OverviewTab />}
      {tab === "users" && <UsersTab />}
      {tab === "classes" && <Classes />}
      {tab === "library" && <BookManager />}
      {tab === "settings" && <SettingsTab />}
      {tab === "audit" && <AuditLog />}
    </>
  );
}

function OverviewTab() {
  const [teacherId, setTeacherId] = useState("");
  const [classId, setClassId] = useState("");
  const [subject, setSubject] = useState("");
  const [chapterId, setChapterId] = useState("");
  const [d, setD] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (teacherId) qs.set("teacherId", teacherId);
      if (classId) qs.set("classId", classId);
      if (subject) qs.set("subject", subject);
      if (chapterId) qs.set("chapterId", chapterId);
      setD(await api<Overview>(`/api/admin/overview?${qs}`));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [teacherId, classId, subject, chapterId]);
  useEffect(() => {
    void load();
  }, [load]);

  const sel = "rounded-md border border-line bg-white px-2 py-2 text-sm";
  return (
    <>
      <Card title="Filter">
        <div className="flex flex-wrap items-center gap-2">
          <select className={sel} value={teacherId} onChange={(e) => { setTeacherId(e.target.value); setClassId(""); setSubject(""); setChapterId(""); }} aria-label="Teacher"><option value="">All teachers</option>{d?.filters.teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}</select>
          <select className={sel} value={classId} onChange={(e) => setClassId(e.target.value)} aria-label="Class"><option value="">All classes</option>{d?.filters.classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</select>
          <select className={sel} value={subject} onChange={(e) => { setSubject(e.target.value); setChapterId(""); }} aria-label="Subject"><option value="">All subjects</option>{d?.filters.subjects.map((s) => <option key={s} value={s}>{s}</option>)}</select>
          <select className={sel} value={chapterId} onChange={(e) => setChapterId(e.target.value)} aria-label="Chapter"><option value="">All chapters</option>{d?.filters.chapters.map((c) => <option key={c.id} value={c.id}>{c.title}</option>)}</select>
          <Btn variant="ghost" onClick={() => { setTeacherId(""); setClassId(""); setSubject(""); setChapterId(""); }}>Clear</Btn>
        </div>
        <ErrorNote message={error} />
      </Card>
      {!d ? <Busy label="Loading…" /> : (
        <>
          <div className="grid gap-4 sm:grid-cols-4">
            {([["Students", d.totals.students], ["Teachers", d.totals.teachers], ["Classes", d.totals.classes], ["Passages", d.totals.passages]] as const).map(([l, v]) => <Card key={l}><p className="text-sm text-slate-600">{l}</p><p className="font-display text-4xl font-semibold leading-none">{v}</p></Card>)}
          </div>
          <Card title={`Students (${d.students.length})`}>
            {d.students.length === 0 ? <Empty>No students match these filters.</Empty> : (
              <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-slate-600"><tr><th className="py-2 pr-3 font-medium">Student</th><th className="py-2 pr-3 font-medium">Classes</th><th className="py-2 pr-3 font-medium">Mastery</th><th className="py-2 pr-3 font-medium">Answers</th><th className="py-2 pr-3 font-medium">Streak</th><th className="py-2 font-medium">Last active</th></tr></thead>
                <tbody className="divide-y divide-line">{d.students.map((s) => <tr key={s.id}><td className="py-2 pr-3"><span className="block font-medium">{s.name} {s.disabled && <Pill tone="bad">off</Pill>}</span><span className="text-xs text-slate-500">{s.email}</span></td><td className="py-2 pr-3">{s.classes || "—"}</td><td className="py-2 pr-3">{s.avgMastery === null ? "—" : Math.round(s.avgMastery)}</td><td className="py-2 pr-3">{s.answers}</td><td className="py-2 pr-3">{s.streak}</td><td className="py-2">{s.lastActive ? new Date(s.lastActive).toLocaleDateString() : "—"}</td></tr>)}</tbody></table></div>
            )}
          </Card>
          <Card title={`Passages (${d.passages.length})`}>
            {d.passages.length === 0 ? <Empty>No passages match these filters.</Empty> : (
              <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-slate-600"><tr><th className="py-2 pr-3 font-medium">Passage</th><th className="py-2 pr-3 font-medium">Subject</th><th className="py-2 pr-3 font-medium">Owner</th><th className="py-2 pr-3 font-medium">Ideas</th><th className="py-2 pr-3 font-medium">Started</th><th className="py-2 font-medium">Avg mastery</th></tr></thead>
                <tbody className="divide-y divide-line">{d.passages.map((p) => <tr key={p.id}><td className="py-2 pr-3"><span className="block font-medium">{p.chapter}</span>{p.title !== p.chapter && <span className="text-xs text-slate-500">{p.title}</span>}</td><td className="py-2 pr-3">{p.subject}</td><td className="py-2 pr-3">{p.owner}</td><td className="py-2 pr-3">{p.nodes}</td><td className="py-2 pr-3">{p.studentsStarted}</td><td className="py-2">{p.avgMastery === null ? "—" : Math.round(p.avgMastery)}</td></tr>)}</tbody></table></div>
            )}
          </Card>
        </>
      )}
    </>
  );
}

function UsersTab() {
  const [role, setRole] = useState("");
  const [q, setQ] = useState("");
  const [users, setUsers] = useState<UserRow[] | null>(null);
  const [classes, setClasses] = useState<UserClass[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [movingId, setMovingId] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const qs = new URLSearchParams();
      if (role) qs.set("role", role);
      if (q) qs.set("q", q);
      const [userResult, classResult] = await Promise.all([
        api<{ users: UserRow[] }>(`/api/admin/users?${qs}`),
        api<{ classes: { id: string; name: string }[] }>("/api/classes"),
      ]);
      setUsers(userResult.users);
      setClasses(classResult.classes);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [role, q]);
  useEffect(() => {
    void load();
  }, [load]);
  async function patch(id: string, b: object) {
    setError(null);
    try {
      await send("PATCH", `/api/admin/users/${id}`, b);
      await load();
    } catch (e) {
      setError((e as Error).message);
    }
  }
  async function moveStudent(user: UserRow, classId: string | null) {
    setError(null);
    setNotice(null);
    setMovingId(user.id);
    try {
      await send("PATCH", `/api/admin/users/${user.id}`, { classId });
      setNotice(classId
        ? `${user.name} moved to ${classes.find((c) => c.id === classId)?.name ?? "the selected class"}.`
        : `${user.name} removed from all classes.`);
      await load();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setMovingId(null);
    }
  }
  return (
    <Card title="Users">
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        <select className="rounded-md border border-line bg-white px-2 py-2" value={role} onChange={(e) => setRole(e.target.value)} aria-label="Role"><option value="">All roles</option><option value="student">Students</option><option value="teacher">Teachers</option><option value="admin">Admins</option></select>
        <input className="w-52 rounded-md border border-line px-2 py-2" placeholder="Search name or email" value={q} onChange={(e) => setQ(e.target.value)} aria-label="Search" />
      </div>
      <ErrorNote message={error} />
      {notice && <p className="mb-2 text-sm text-accent-deep">{notice}</p>}
      {!users ? <Busy label="Loading…" /> : (
        <div className="overflow-x-auto"><table className="w-full text-left text-sm"><thead className="text-slate-600"><tr><th className="py-2 pr-3 font-medium">Name</th><th className="py-2 pr-3 font-medium">Role</th><th className="py-2 pr-3 font-medium">Classes</th><th className="py-2 pr-3 font-medium">Joined</th><th /></tr></thead>
          <tbody className="divide-y divide-line">{users.map((u) => (
            <tr key={u.id}>
              <td className="py-2 pr-3"><span className="block font-medium">{u.name} {u.disabled && <Pill tone="bad">turned off</Pill>}</span><span className="text-xs text-slate-500">{u.email}</span></td>
              <td className="py-2 pr-3"><select className="rounded-md border border-line bg-white px-2 py-1" value={u.role} onChange={(e) => patch(u.id, { role: e.target.value })} aria-label={`Role for ${u.name}`}><option value="student">Student</option><option value="teacher">Teacher</option><option value="admin">Admin</option></select></td>
              <td className="py-2 pr-3">{u.role === "student" ? (
                <StudentClassControl
                  key={`${u.id}:${u.classes.map((c) => c.id).sort().join(",")}`}
                  user={u}
                  classes={classes}
                  busy={movingId === u.id}
                  onMove={(classId) => moveStudent(u, classId)}
                />
              ) : <span className="text-slate-400">—</span>}</td>
              <td className="py-2 pr-3">{new Date(u.createdAt).toLocaleDateString()}</td>
              <td className="py-2 text-right"><button className={`text-xs underline ${u.disabled ? "text-accent" : "text-red-700"}`} onClick={() => patch(u.id, { disabled: !u.disabled })}>{u.disabled ? "Turn on" : "Turn off"}</button></td>
            </tr>))}</tbody></table></div>
      )}
      <p className="mt-3 text-xs text-slate-500">Changing a student’s class replaces all their current class memberships. You cannot change your own account here. Turning an account off signs it out immediately.</p>
    </Card>
  );
}

function StudentClassControl({ user, classes, busy, onMove }: { user: UserRow; classes: UserClass[]; busy: boolean; onMove: (classId: string | null) => void }) {
  const noClass = "__none__";
  const [destinationId, setDestinationId] = useState(() => (
    user.classes.length === 1 ? user.classes[0].id : user.classes.length === 0 ? noClass : ""
  ));
  const unchanged = destinationId === noClass
    ? user.classes.length === 0
    : user.classes.length === 1 && user.classes[0].id === destinationId;

  return (
    <div className="min-w-52 space-y-1">
      <p className="text-xs text-slate-600">Current: {user.classes.map((c) => c.name).join(", ") || "Unassigned"}</p>
      <div className="flex items-center gap-1">
        <select
          className="min-w-0 rounded-md border border-line bg-white px-2 py-1 text-xs"
          value={destinationId}
          onChange={(e) => setDestinationId(e.target.value)}
          aria-label={`Move ${user.name} to class`}
        >
          <option value="">Choose destination…</option>
          <option value={noClass}>Unassigned</option>
          {classes.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
        </select>
        <button
          className="shrink-0 text-xs text-accent-deep underline disabled:text-slate-400"
          disabled={busy || !destinationId || unchanged}
          onClick={() => onMove(destinationId === noClass ? null : destinationId)}
        >
          {busy ? "Moving…" : "Move"}
        </button>
      </div>
    </div>
  );
}

function SettingsTab() {
  const [s, setS] = useState<Settings | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    api<Settings>("/api/admin/settings").then(setS).catch((e) => setError((e as Error).message));
  }, []);
  if (!s) return error ? <ErrorNote message={error} /> : <Busy label="Loading…" />;
  const invalid = s.defaultHintPenalties.cumulativePct.some((x, i, a) => i > 0 && x < a[i - 1]);
  async function save() {
    setError(null);
    setMsg(null);
    try {
      setS((await send("PATCH", "/api/admin/settings", s) as Settings));
      setMsg("Saved.");
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Card title="School-wide settings">
      <div className="space-y-4 text-sm">
        <label className="flex items-start gap-2">
          <input type="checkbox" className="mt-1" checked={s.allowCameraCheck} onChange={(e) => setS({ ...s, allowCameraCheck: e.target.checked })} />
          <span><span className="font-medium">Allow camera checks on quizzes.</span> Teachers can then switch them on per class. Checks run in the student's browser, nothing is recorded or uploaded, and only event counts are kept. If students are minors, make sure your school's policy and local children's-data rules allow this and that guardians are informed.</span>
        </label>
        <label className="flex items-center gap-2">Default days from learning to the first quiz
          <input type="number" min={1} max={14} className="w-20 rounded-md border border-line px-2 py-1" value={s.defaultQuizDays} onChange={(e) => setS({ ...s, defaultQuizDays: Number(e.target.value) })} />
        </label>
        <div>
          <p className="mb-1 font-medium">Default hint penalties (for passages students add themselves)</p>
          <div className="grid gap-2 sm:grid-cols-5">
            {s.defaultHintPenalties.cumulativePct.map((v, i) => <label key={i} className="text-sm"><span className="mb-0.5 block">Hint {i + 1} (%)</span><input type="number" min={0} max={95} className={inputCls} value={v} onChange={(e) => setS({ ...s, defaultHintPenalties: { ...s.defaultHintPenalties, cumulativePct: s.defaultHintPenalties.cumulativePct.map((x, k) => (k === i ? Number(e.target.value) : x)) as PenaltyConfig["cumulativePct"] } })} /></label>)}
            <label className="text-sm"><span className="mb-0.5 block">Marks floor (%)</span><input type="number" min={0} max={60} className={inputCls} value={s.defaultHintPenalties.floorPct} onChange={(e) => setS({ ...s, defaultHintPenalties: { ...s.defaultHintPenalties, floorPct: Number(e.target.value) } })} /></label>
          </div>
          <p className="mt-1 text-xs text-slate-600">A student who opens hints 1 to 4 keeps {s.defaultHintPenalties.cumulativePct.map((p) => pct(Math.max(s.defaultHintPenalties.floorPct, 100 - p) / 100)).join(", ")}. Teachers can override this per class.</p>
          {invalid && <p className="text-red-700">Each hint must cost at least as much in total as the one before it.</p>}
          <button className="mt-1 text-xs text-accent underline" onClick={() => setS({ ...s, defaultHintPenalties: DEFAULT_PENALTIES })}>Reset to 5 / 15 / 25 / 40, floor 20</button>
        </div>
        <ErrorNote message={error} />
        {msg && <p className="text-accent-deep">{msg}</p>}
        <Btn onClick={save} disabled={invalid}>Save settings</Btn>
      </div>
    </Card>
  );
}

function Classes() {
  const [rows, setRows] = useState<{ id: string; name: string; joinCode: string; teacher?: string | null; teacherId: string | null; students: number; passages: number; sections?: { id: string; name: string; joinCode: string; students: number }[] }[] | null>(null);
  const [teachers, setTeachers] = useState<{ id: string; name: string }[]>([]);
  const [name, setName] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [assigning, setAssigning] = useState<{ [classId: string]: string }>({});
  const [openSections, setOpenSections] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const [c, u] = await Promise.all([
        api<{ classes: { id: string; name: string; joinCode: string; teacher?: string | null; teacherId: string | null; students: number; passages: number; sections: { id: string; name: string; joinCode: string; students: number }[] }[] }>("/api/classes"),
        api<{ users: { id: string; name: string; role: string; disabled: boolean }[] }>("/api/admin/users?role=teacher"),
      ]);
      setRows(c.classes);
      setTeachers(u.users.filter((x) => x.role === "teacher" && !x.disabled).map((x) => ({ id: x.id, name: x.name })));
      setErr(null);
    } catch (e) { setErr((e as Error).message); }
  }, []);
  useEffect(() => { void load(); }, [load]);

  async function create() {
    setErr(null); setNotice(null);
    try {
      await post("/api/classes", { name });
      setName("");
      setNotice("Class created. Add sections below so students can join.");
      await load();
    } catch (e) { setErr((e as Error).message); }
  }

  async function assignTeacher(classId: string, teacherId: string | null) {
    setErr(null);
    try {
      await api(`/api/classes/${classId}`, { method: "PATCH", headers: { "Content-Type": "application/json" }, body: JSON.stringify({ teacherId }) });
      setAssigning((cur) => { const n = { ...cur }; delete n[classId]; return n; });
      setNotice(teacherId ? "Teacher assigned." : "Teacher removed.");
      await load();
    } catch (e) { setErr((e as Error).message); }
  }

  async function remove(id: string, label: string) {
    if (!confirm(`Delete class "${label}"? This cannot be undone.`)) return;
    setErr(null); setNotice(null);
    try {
      await api(`/api/classes/${id}`, { method: "DELETE" });
      await load();
    } catch (e) { setErr((e as Error).message); }
  }

  return (
    <Card title="Classes">
      <p className="mb-3 text-sm text-slate-600">Create a class, add sections with their own join codes, and assign a teacher and books later.</p>
      <div className="flex flex-wrap items-end gap-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Class name</span>
          <input className={`${inputCls} min-w-[14rem]`} value={name} onChange={(e) => setName(e.target.value)} placeholder="e.g. Biology 11A" aria-label="Class name" />
        </label>
        <Btn onClick={create} disabled={!name.trim()}>Create class</Btn>
      </div>
      <ErrorNote message={err} />
      {notice && <p className="mt-2 text-sm text-accent-deep">{notice}</p>}
      {!rows ? <Busy label="Loading classes…" /> : rows.length === 0 ? <div className="mt-3"><Empty>No classes yet.</Empty></div> : (
        <div className="mt-3 overflow-x-auto">
          <table className="w-full text-left text-sm">
            <thead className="text-slate-600"><tr><th className="py-2 pr-3 font-medium">Class</th><th className="py-2 pr-3 font-medium">Teacher</th><th className="py-2 pr-3 font-medium">Default code</th><th className="py-2 pr-3 font-medium">Students</th><th className="py-2 pr-3 font-medium">Passages</th><th className="py-2 pr-3 font-medium">Sections</th><th className="py-2 font-medium" /></tr></thead>
            <tbody className="divide-y divide-line">{rows.map((c) => {
              const sel = assigning[c.id] ?? c.teacherId ?? "";
              const changed = sel !== (c.teacherId ?? "");
              return (
                <Fragment key={c.id}>
                  <tr>
                    <td className="py-2 pr-3 font-medium">{c.name}</td>
                    <td className="py-2 pr-3">{c.teacher ?? <span className="text-slate-400">— unassigned</span>}</td>
                    <td className="py-2 pr-3 font-mono">{c.joinCode}</td>
                    <td className="py-2 pr-3">{c.students}</td>
                    <td className="py-2 pr-3">{c.passages}</td>
                    <td className="py-2 pr-3">
                      <button className="text-xs text-accent-deep underline" onClick={() => setOpenSections((cur) => (cur === c.id ? null : c.id))}>
                        {openSections === c.id ? "Hide" : `Manage (${c.sections?.length ?? 1})`}
                      </button>
                    </td>
                    <td className="py-2 text-right">
                      <div className="flex items-center justify-end gap-1">
                        <select className="rounded-md border border-line bg-white px-2 py-1 text-xs" value={sel} onChange={(e) => setAssigning((cur) => ({ ...cur, [c.id]: e.target.value }))} aria-label={`Teacher for ${c.name}`}>
                          <option value="">Unassigned</option>
                          {teachers.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
                        </select>
                        <Btn className="text-xs px-2 py-1" onClick={() => assignTeacher(c.id, sel || null)} disabled={!changed}>Save</Btn>
                        <button className="text-xs text-red-700 underline" onClick={() => remove(c.id, c.name)}>Delete</button>
                      </div>
                    </td>
                  </tr>
                  {openSections === c.id && <tr><td colSpan={7} className="bg-desk/30 p-3"><SectionManager classId={c.id} onChanged={load} /></td></tr>}
                </Fragment>
              );
            })}</tbody>
          </table>
        </div>
      )}
    </Card>
  );
}

function AuditLog() {
  const [e, setE] = useState<{ id: string; action: string; target: string; actor: string | null; at: string }[] | null>(null);
  useEffect(() => {
    api<{ entries: typeof e }>("/api/admin/audit").then((r) => setE(r.entries));
  }, []);
  if (!e) return <Busy label="Loading…" />;
  return (
    <Card title="Activity log">
      {e.length === 0 ? <Empty>Nothing yet.</Empty> : <ul className="divide-y divide-line text-sm">{e.map((x) => <li key={x.id} className="py-2"><span className="font-medium">{x.actor ?? "Unknown"}</span> {x.action.replace(/_/g, " ")} <span className="text-slate-500">· {new Date(x.at).toLocaleString()}</span></li>)}</ul>}
    </Card>
  );
}
