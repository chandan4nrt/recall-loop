"use client";
import { useCallback, useEffect, useState } from "react";
import { api, post, type PassageSummary, type User } from "@/lib/client";
import AdminPanel from "./AdminPanel";
import AuthGate from "./AuthGate";
import BookShelf from "./BookShelf";
import Authoring from "./Authoring";
import ConnectDots from "./ConnectDots";
import ExamPanicReset from "./ExamPanicReset";
import LastMinute from "./LastMinute";
import MasteryDashboard from "./MasteryDashboard";
import MemoryTools from "./MemoryTools";
import MyDictionary from "./MyDictionary";
import PassageLibrary from "./PassageLibrary";
import CalendarView from "./CalendarView";
import HistoryView from "./HistoryView";
import StudyPlan from "./StudyPlan";
import WeakAreasTeacher from "./WeakAreasTeacher";
import Practice from "./Practice";
import QuestionBank from "./QuestionBank";
import QuizView from "./QuizView";
import ReadingView from "./ReadingView";
import ReverseBuilder from "./ReverseBuilder";
import StatusBanner from "./StatusBanner";
import TeacherClasses from "./TeacherClasses";
import TeacherDoubts from "./TeacherDoubts";
import TeacherVideos from "./TeacherVideos";
import TodayPanel from "./TodayPanel";
import WordGames from "./WordGames";
import { Empty, ErrorNote } from "./ui";

type TabId = "today" | "calendar" | "history" | "plan" | "library" | "books" | "read" | "dictionary" | "author" | "practice" | "bank" | "quiz" | "games" | "dots" | "rebuild" | "memory" | "mastery" | "lastminute" | "panic" | "classes" | "weak" | "doubts" | "videos" | "admin";

const STUDENT_GROUPS: { title: string; tabs: { id: TabId; label: string }[] }[] = [
  { title: "Learn", tabs: [{ id: "today", label: "Today" }, { id: "calendar", label: "Calendar" }, { id: "books", label: "Books" }, { id: "library", label: "Library" }, { id: "read", label: "Read" }, { id: "history", label: "History" }, { id: "dictionary", label: "My dictionary" }] },
  { title: "Practise", tabs: [{ id: "author", label: "Write questions" }, { id: "practice", label: "Practice" }, { id: "bank", label: "Question bank" }, { id: "quiz", label: "Quizzes" }, { id: "games", label: "Word games" }, { id: "dots", label: "Connect the dots" }, { id: "rebuild", label: "Rebuild from memory" }, { id: "memory", label: "Remember it" }] },
  { title: "Review", tabs: [{ id: "plan", label: "Study plan & reminders" }, { id: "mastery", label: "Mastery" }, { id: "lastminute", label: "Last-minute doubts" }, { id: "panic", label: "I blanked out" }] },
];
const TEACHER_GROUPS: typeof STUDENT_GROUPS = [
  { title: "Teach", tabs: [{ id: "calendar", label: "Calendar" }, { id: "books", label: "Books" }, { id: "library", label: "Passages" }, { id: "classes", label: "Classes" }, { id: "weak", label: "Weak areas & learning path" }, { id: "doubts", label: "Student doubts" }] },
  { title: "Content", tabs: [{ id: "read", label: "Read and moderate" }, { id: "bank", label: "Question bank" }, { id: "videos", label: "Videos" }] },
];
const ADMIN_GROUPS: typeof STUDENT_GROUPS = [{ title: "Admin", tabs: [{ id: "admin", label: "Administration" }, { id: "books", label: "Books" }] }];

const NEEDS_PASSAGE: TabId[] = ["read", "author", "practice", "bank", "quiz", "games", "dots", "rebuild", "panic", "videos"];
const PICKER_TABS: TabId[] = [...NEEDS_PASSAGE, "mastery", "dictionary", "memory"];

export default function AppShell() {
  const [user, setUser] = useState<User | null | undefined>(undefined);
  useEffect(() => {
    api<{ user: User | null }>("/api/auth/me").then((r) => setUser(r.user)).catch(() => setUser(null));
  }, []);
  if (user === undefined) return <p className="p-8 text-sm text-slate-600">Loading…</p>;
  if (user === null) return <AuthGate onAuthed={setUser} />;
  return <Workspace user={user} onLogout={() => setUser(null)} />;
}

function Workspace({ user, onLogout }: { user: User; onLogout: () => void }) {
  const isTeacher = user.role === "teacher";
  const isAdmin = user.role === "admin";
  const groups = isAdmin ? ADMIN_GROUPS : isTeacher ? TEACHER_GROUPS : STUDENT_GROUPS;
  const [tab, setTab] = useState<TabId>(isAdmin ? "admin" : isTeacher ? "library" : "today");
  const [passages, setPassages] = useState<PassageSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [sidebarOpen, setSidebarOpen] = useState(true);

  const refresh = useCallback(async (selectId?: string) => {
    if (isAdmin) return;
    try {
      const r = await api<{ passages: PassageSummary[] }>("/api/passages");
      setPassages(r.passages);
      setSelectedId((cur) => selectId ?? (r.passages.some((p) => p.id === cur) ? cur : (r.passages[0]?.id ?? "")));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [isAdmin]);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function logout() {
    await post("/api/auth/logout", {}).catch(() => undefined);
    onLogout();
  }

  const selected = passages.find((p) => p.id === selectedId) ?? null;
  const needsPassage = NEEDS_PASSAGE.includes(tab);
  const roleLabel = isAdmin ? "Administrator" : isTeacher ? "Teacher" : "Student";

  return (
    <div className="mx-auto flex min-h-screen max-w-6xl flex-col gap-6 px-4 py-6 md:flex-row">
      {sidebarOpen ? (
        <aside className="print:hidden md:w-60 md:shrink-0">
          <div className="flex items-start justify-between gap-3">
            <div>
              <h1 className="text-2xl font-semibold">Recall Loop</h1>
              <p className="mt-1 text-sm text-slate-600">{user.displayName} · {roleLabel}</p>
              <button onClick={logout} className="mt-1 text-sm text-accent underline underline-offset-2">Sign out</button>
            </div>
            <button onClick={() => setSidebarOpen(false)} aria-label="Hide sidebar" title="Hide sidebar" className="rounded-md border border-line bg-white px-2 py-1 text-sm leading-none text-slate-600 hover:bg-desk">‹</button>
          </div>

          <nav aria-label="Sections" className="mt-5 space-y-4">
            {groups.map((g) => (
              <div key={g.title}>
                <p className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-500">{g.title}</p>
                <div className="flex flex-wrap gap-1.5 md:flex-col">
                  {g.tabs.map((t) => (
                    <button key={t.id} onClick={() => setTab(t.id)} aria-current={tab === t.id ? "page" : undefined}
                      className={`rounded-md px-3 py-2 text-left text-sm font-medium transition-colors ${tab === t.id ? "bg-accent text-white" : t.id === "panic" ? "bg-mark/70 text-ink hover:bg-mark" : "border border-line bg-white text-ink hover:bg-white/60"}`}>
                      {t.label}
                    </button>
                  ))}
                </div>
              </div>
            ))}
          </nav>

          {!isAdmin && PICKER_TABS.includes(tab) && (
            <div className="mt-6">
              <label htmlFor="passage" className="mb-1 block text-sm font-medium">Working on</label>
              <select id="passage" value={selectedId} onChange={(e) => setSelectedId(e.target.value)} className="w-full rounded-md border border-line bg-white px-2 py-2 text-sm" disabled={!passages.length}>
                {passages.length === 0 && <option value="">No passages yet</option>}
                {passages.map((p) => <option key={p.id} value={p.id}>{p.chapterTitle}{p.title ? ` — ${p.title}` : ""}</option>)}
              </select>
              {selected && !isTeacher && <p className="mt-1 text-xs text-slate-500">{selected.nodeCount} ideas · cycle {selected.currentCycle} of 4</p>}
            </div>
          )}
        </aside>
      ) : (
        <div className="print:hidden md:w-auto">
          <button onClick={() => setSidebarOpen(true)} className="rounded-md border border-line bg-white px-3 py-2 text-sm font-medium text-ink hover:bg-desk">☰ Menu</button>
        </div>
      )}

      <main className="min-w-0 flex-1 space-y-4">
        {!isAdmin && <StatusBanner />}
        <ErrorNote message={error} />
        {needsPassage && !selected ? (
          <Empty>{isTeacher ? "Add a passage in Passages first." : "Add a passage, or join a class that has one, in the Library first."}</Empty>
        ) : (
          <>
            {tab === "today" && <TodayPanel onGo={(t, id) => { setSelectedId(id); setTab(t); }} />}
            {tab === "calendar" && <CalendarView user={user} />}
            {tab === "history" && <HistoryView />}
            {tab === "plan" && <StudyPlan />}
            {tab === "books" && <BookShelf user={user} />}
            {tab === "library" && <PassageLibrary user={user} passages={passages} onChanged={refresh} onOpen={(id) => { setSelectedId(id); setTab("read"); }} />}
            {tab === "read" && selected && <ReadingView key={selected.id} passage={selected} user={user} />}
            {tab === "dictionary" && <MyDictionary passage={selected} />}
            {tab === "author" && selected && <Authoring key={selected.id} passage={selected} onChanged={() => refresh(selected.id)} />}
            {tab === "practice" && selected && <Practice key={selected.id} passage={selected} onChanged={() => refresh(selected.id)} />}
            {tab === "bank" && selected && <QuestionBank key={selected.id} passage={selected} user={user} />}
            {tab === "quiz" && selected && <QuizView key={selected.id} passage={selected} />}
            {tab === "games" && selected && <WordGames key={selected.id} passage={selected} />}
            {tab === "dots" && selected && <ConnectDots key={selected.id} passage={selected} />}
            {tab === "rebuild" && selected && <ReverseBuilder key={selected.id} passage={selected} />}
            {tab === "memory" && <MemoryTools passage={selected} />}
            {tab === "mastery" && <MasteryDashboard passages={passages} selectedId={selectedId} onSelect={setSelectedId} />}
            {tab === "lastminute" && <LastMinute />}
            {tab === "panic" && selected && <ExamPanicReset key={selected.id} passage={selected} />}
            {tab === "classes" && isTeacher && <TeacherClasses />}
            {tab === "weak" && isTeacher && <WeakAreasTeacher />}
            {tab === "doubts" && isTeacher && <TeacherDoubts />}
            {tab === "videos" && isTeacher && selected && <TeacherVideos key={selected.id} passage={selected} />}
            {tab === "admin" && isAdmin && <AdminPanel />}
          </>
        )}
      </main>
    </div>
  );
}
