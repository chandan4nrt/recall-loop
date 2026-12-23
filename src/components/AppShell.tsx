"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import type { LucideIcon } from "lucide-react";
import {
  BarChart3,
  BookMarked,
  BookOpen,
  Brain,
  CalendarDays,
  ChevronDown,
  ChevronLeft,
  ChevronRight,
  ClipboardList,
  Database,
  Dumbbell,
  History,
  Languages,
  LayoutDashboard,
  LifeBuoy,
  Library,
  LogOut,
  Menu,
  Network,
  PenLine,
  Puzzle,
  RefreshCw,
  Route,
  Shield,
  Sparkles,
  Timer,
  Users,
  Video,
  X,
} from "lucide-react";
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
type Section = "Workspace" | "Learn" | "Practice" | "Active Recall" | "Progress";
type NavItem = { id: TabId; label: string; icon: LucideIcon };
type NavGroup = { title: Section; tabs: NavItem[] };

const SECTIONS: Section[] = ["Workspace", "Learn", "Practice", "Active Recall", "Progress"];
const item = (id: TabId, label: string, icon: LucideIcon): NavItem => ({ id, label, icon });

const NAV_GROUPS: Record<User["role"], NavGroup[]> = {
  student: [
    { title: "Workspace", tabs: [item("today", "Today", LayoutDashboard), item("calendar", "Calendar", CalendarDays), item("books", "Books", Library), item("library", "Library", BookOpen)] },
    { title: "Learn", tabs: [item("read", "Read", BookMarked), item("dictionary", "My dictionary", Languages), item("plan", "Study plan & reminders", Route)] },
    { title: "Practice", tabs: [item("author", "Write questions", PenLine), item("practice", "Practice", Dumbbell), item("bank", "Question bank", Database), item("quiz", "Quizzes", ClipboardList), item("games", "Word games", Puzzle), item("dots", "Connect the dots", Network)] },
    { title: "Active Recall", tabs: [item("rebuild", "Rebuild from memory", RefreshCw), item("memory", "Remember it", Brain), item("lastminute", "Last-minute doubts", Timer), item("panic", "I blanked out", LifeBuoy)] },
    { title: "Progress", tabs: [item("mastery", "Mastery", BarChart3), item("history", "History", History)] },
  ],
  teacher: [
    { title: "Workspace", tabs: [item("calendar", "Calendar", CalendarDays), item("classes", "Classes", Users), item("library", "Passages", BookOpen)] },
    { title: "Learn", tabs: [item("books", "Books", Library), item("read", "Read and moderate", BookMarked), item("videos", "Videos", Video)] },
    { title: "Practice", tabs: [item("bank", "Question bank", Database), item("weak", "Weak areas & learning path", Route), item("doubts", "Student doubts", LifeBuoy)] },
  ],
  admin: [
    { title: "Workspace", tabs: [item("admin", "Administration", Shield), item("books", "Books", Library)] },
  ],
};

const DEFAULT_OPEN: Record<Section, boolean> = {
  Workspace: true,
  Learn: true,
  Practice: true,
  "Active Recall": true,
  Progress: true,
};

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
  const groups = useMemo(() => NAV_GROUPS[user.role], [user.role]);
  const [tab, setTab] = useState<TabId>(isAdmin ? "admin" : isTeacher ? "library" : "today");
  const [passages, setPassages] = useState<PassageSummary[]>([]);
  const [selectedId, setSelectedId] = useState<string>("");
  const [error, setError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const [openSections, setOpenSections] = useState<Record<Section, boolean>>(DEFAULT_OPEN);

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

  useEffect(() => {
    const active = groups.find((group) => group.tabs.some((entry) => entry.id === tab));
    if (!active) return;
    setOpenSections((current) => current[active.title] ? current : { ...current, [active.title]: true });
  }, [groups, tab]);

  useEffect(() => {
    if (!mobileOpen) return;
    const oldOverflow = document.body.style.overflow;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMobileOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", onKeyDown);
    return () => {
      document.body.style.overflow = oldOverflow;
      window.removeEventListener("keydown", onKeyDown);
    };
  }, [mobileOpen]);

  async function logout() {
    await post("/api/auth/logout", {}).catch(() => undefined);
    onLogout();
  }

  const navigate = useCallback((id: TabId) => {
    setTab(id);
    setMobileOpen(false);
  }, []);
  const toggleSection = useCallback((section: Section) => {
    setOpenSections((current) => ({ ...current, [section]: !current[section] }));
  }, []);

  const selected = passages.find((p) => p.id === selectedId) ?? null;
  const chapterGroups = useMemo(() => {
    const groups = new Map<string, { key: string; title: string; chapterNumber: number; classNumbers: string[]; passages: PassageSummary[] }>();
    for (const p of passages) {
      const key = `${p.chapterNumber}\u0000${p.chapterTitle}\u0000${p.classNumbers.join(",")}\u0000${p.syllabusScope}`;
      const group = groups.get(key);
      if (group) group.passages.push(p);
      else groups.set(key, { key, title: p.chapterTitle, chapterNumber: p.chapterNumber, classNumbers: p.classNumbers, passages: [p] });
    }
    return [...groups.values()];
  }, [passages]);
  const activeChapterKey = selected
    ? `${selected.chapterNumber}\u0000${selected.chapterTitle}\u0000${selected.classNumbers.join(",")}\u0000${selected.syllabusScope}`
    : chapterGroups[0]?.key ?? "";
  const needsPassage = NEEDS_PASSAGE.includes(tab);
  const roleLabel = isAdmin ? "Administrator" : isTeacher ? "Teacher" : "Student";
  const showPicker = !isAdmin && PICKER_TABS.includes(tab);
  const sidebarProps = {
    user,
    roleLabel,
    groups,
    tab,
    onNavigate: navigate,
    selected,
    chapterGroups,
    activeChapterKey,
    showPicker,
    onSelectPassage: setSelectedId,
    onLogout: logout,
    openSections,
    onToggleSection: toggleSection,
  };

  return (
    <div className="min-h-screen bg-desk print:bg-white">
      <div className="mx-auto flex max-w-7xl">
        <Sidebar
          {...sidebarProps}
          collapsed={collapsed}
          onToggleCollapse={() => setCollapsed((value) => !value)}
          className={`sticky top-0 hidden h-screen shrink-0 md:flex ${collapsed ? "w-[76px]" : "w-[272px]"}`}
        />

        {mobileOpen && (
          <div className="fixed inset-0 z-50 md:hidden">
            <button type="button" aria-label="Close navigation" onClick={() => setMobileOpen(false)} className="absolute inset-0 h-full w-full bg-slate-900/30 backdrop-blur-sm" />
            <Sidebar
              {...sidebarProps}
              collapsed={false}
              mobile
              onToggleCollapse={() => setMobileOpen(false)}
              className="absolute inset-y-0 left-0 w-[288px] max-w-[86vw] shadow-2xl"
            />
          </div>
        )}

        <div className="min-w-0 flex-1">
          <header className="sticky top-0 z-30 flex items-center justify-between gap-3 border-b border-line bg-white/90 px-4 py-3 backdrop-blur md:hidden">
            <button type="button" onClick={() => setMobileOpen(true)} className="flex items-center gap-2 rounded-lg px-1 py-1 text-sm font-medium text-ink hover:bg-desk">
              <Menu size={18} strokeWidth={1.8} />
              <span className="font-display text-lg">Recall Loop</span>
            </button>
            <span className="truncate text-xs text-slate-500">{selected?.chapterTitle ?? roleLabel}</span>
          </header>

          <main className="mx-auto w-full max-w-5xl space-y-4 px-4 py-6">
            {!isAdmin && <StatusBanner />}
            <ErrorNote message={error} />
            {needsPassage && !selected ? (
              <Empty>{isTeacher ? "Add a passage in Passages first." : "Add a passage, or join a class that has one, in the Library first."}</Empty>
            ) : (
              <>
                {tab === "today" && <TodayPanel onGo={(next, id) => { setSelectedId(id); navigate(next); }} />}
                {tab === "calendar" && <CalendarView user={user} />}
                {tab === "history" && <HistoryView />}
                {tab === "plan" && <StudyPlan />}
                {tab === "books" && <BookShelf user={user} />}
                {tab === "library" && <PassageLibrary user={user} passages={passages} onChanged={refresh} onOpen={(id) => { setSelectedId(id); navigate("read"); }} />}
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
      </div>
    </div>
  );
}

type SidebarProps = {
  user: User;
  roleLabel: string;
  groups: NavGroup[];
  tab: TabId;
  onNavigate: (id: TabId) => void;
  selected: PassageSummary | null;
  chapterGroups: { key: string; title: string; chapterNumber: number; classNumbers: string[]; passages: PassageSummary[] }[];
  activeChapterKey: string;
  showPicker: boolean;
  onSelectPassage: (id: string) => void;
  onLogout: () => void;
  openSections: Record<Section, boolean>;
  onToggleSection: (section: Section) => void;
  collapsed: boolean;
  onToggleCollapse: () => void;
  mobile?: boolean;
  className?: string;
};

function Sidebar({ user, roleLabel, groups, tab, onNavigate, selected, chapterGroups, activeChapterKey, showPicker, onSelectPassage, onLogout, openSections, onToggleSection, collapsed, onToggleCollapse, mobile = false, className = "" }: SidebarProps) {
  const initials = user.displayName.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]?.toUpperCase()).join("") || "RL";
  const activeGroup = chapterGroups.find((g) => g.key === activeChapterKey) ?? chapterGroups[0] ?? null;
  const chapterLabel = (g: { chapterNumber: number; classNumbers: string[]; title: string }) =>
    [g.classNumbers.map((n) => `Class ${n}`).join(", "), g.chapterNumber > 0 ? `Chapter ${g.chapterNumber}` : "", g.title].filter(Boolean).join(" · ");
  return (
    <aside aria-label="Learning workspace navigation" className={`print:hidden flex flex-col border-r border-line bg-white ${collapsed ? "items-center px-2 py-4" : "px-3 py-4"} ${className}`}>
      <div className={`flex w-full items-start ${collapsed ? "flex-col items-center gap-2" : "items-center justify-between gap-2"} px-1`}>
        <div className={`flex items-center ${collapsed ? "justify-center" : "gap-2.5"}`}>
          <span className="grid h-9 w-9 shrink-0 place-items-center rounded-xl bg-accent font-display text-sm font-semibold text-white shadow-sm">RL</span>
          {!collapsed && (
            <div className="min-w-0">
              <p className="font-display text-lg leading-tight">Recall Loop</p>
              <p className="mt-0.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">Learning workspace</p>
            </div>
          )}
        </div>
        <button
          type="button"
          onClick={onToggleCollapse}
          aria-label={mobile ? "Close navigation" : collapsed ? "Expand sidebar" : "Collapse sidebar"}
          title={mobile ? "Close navigation" : collapsed ? "Expand sidebar" : "Collapse sidebar"}
          className="grid h-8 w-8 place-items-center rounded-lg border border-line bg-white text-slate-500 transition-colors hover:bg-desk hover:text-accent-deep"
        >
          {mobile ? <X size={16} strokeWidth={1.8} /> : collapsed ? <ChevronRight size={16} strokeWidth={1.8} /> : <ChevronLeft size={16} strokeWidth={1.8} />}
        </button>
      </div>

      {showPicker && (
        collapsed ? (
          <button
            type="button"
            onClick={onToggleCollapse}
            title={`Working on: ${activeGroup ? chapterLabel(activeGroup) : "choose a passage"}`}
            aria-label={`Working on ${activeGroup ? chapterLabel(activeGroup) : "a passage"}. Expand sidebar to change it.`}
            className="mt-4 grid h-9 w-9 place-items-center rounded-lg border border-line bg-desk text-slate-500 transition-colors hover:border-accent/30 hover:bg-accent-soft hover:text-accent-deep"
          >
            <BookOpen size={17} strokeWidth={1.8} />
          </button>
        ) : (
          <div className="mt-4 rounded-xl border border-line bg-desk/70 p-2.5 space-y-2">
            <p className="flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400">
              <BookOpen size={12} strokeWidth={1.8} /> Working on
            </p>
            <label className="block">
              <span className="mb-1 block text-[10px] font-medium text-slate-500">Chapter</span>
              <select
                id={mobile ? "chapter-mobile" : "chapter"}
                value={activeGroup?.key ?? ""}
                onChange={(event) => {
                  const group = chapterGroups.find((g) => g.key === event.target.value);
                  const first = group?.passages[0];
                  if (first) onSelectPassage(first.id);
                }}
                className="w-full rounded-lg border border-line bg-white px-2 py-1.5 text-xs text-ink transition-colors hover:border-accent/40"
                disabled={!chapterGroups.length}
              >
                {chapterGroups.length === 0 && <option value="">No chapters yet</option>}
                {chapterGroups.map((group) => (
                  <option key={group.key} value={group.key}>{chapterLabel(group)} ({group.passages.length})</option>
                ))}
              </select>
            </label>
            <label className="block">
              <span className="mb-1 block text-[10px] font-medium text-slate-500">Page in chapter</span>
              <select
                id={mobile ? "passage-mobile" : "passage"}
                value={selected?.id ?? ""}
                onChange={(event) => onSelectPassage(event.target.value)}
                className="w-full rounded-lg border border-line bg-white px-2 py-1.5 text-xs text-ink transition-colors hover:border-accent/40"
                disabled={!activeGroup?.passages.length}
              >
                {!activeGroup?.passages.length && <option value="">No pages yet</option>}
                {activeGroup?.passages.map((passage, index) => (
                  <option key={passage.id} value={passage.id}>{passage.title || `Page ${index + 1}`}</option>
                ))}
              </select>
            </label>
          </div>
        )
      )}

      <nav aria-label="Sections" className={`mt-4 min-h-0 w-full flex-1 overflow-y-auto pr-0.5 ${collapsed ? "space-y-3" : "space-y-4"}`}>
        {groups.map((group) => {
          const open = openSections[group.title];
          return (
            <div key={group.title}>
              {collapsed ? (
                <p title={group.title} className="mb-1 border-t border-line pt-2 text-center text-[9px] font-semibold uppercase tracking-[0.12em] text-slate-400">{group.title.split(" ")[0]}</p>
              ) : (
                <button
                  type="button"
                  onClick={() => onToggleSection(group.title)}
                  aria-expanded={open}
                  className="flex w-full items-center justify-between rounded-md px-2 py-1 text-[10px] font-semibold uppercase tracking-[0.16em] text-slate-400 transition-colors hover:bg-desk hover:text-accent-deep"
                >
                  <span>{group.title}</span>
                  <ChevronDown size={13} strokeWidth={1.8} className={`transition-transform ${open ? "" : "-rotate-90"}`} />
                </button>
              )}
              {(collapsed || open) && (
                <div className={`${collapsed ? "space-y-1" : "mt-1 space-y-0.5"}`}>
                  {group.tabs.map((entry) => (
                    <NavButton key={entry.id} entry={entry} active={tab === entry.id} collapsed={collapsed} onSelect={onNavigate} />
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </nav>

      <div className={`mt-3 w-full border-t border-line pt-3 ${collapsed ? "space-y-2" : "space-y-2 px-0.5"}`}>
        <LearningCard selected={selected} roleLabel={roleLabel} collapsed={collapsed} />
        {collapsed ? (
          <div className="flex flex-col items-center gap-2">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-deep ring-1 ring-accent/20" title={`${user.displayName} · ${roleLabel}`}>{initials}</span>
            <button type="button" onClick={onLogout} aria-label="Sign out" title="Sign out" className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-desk hover:text-accent-deep">
              <LogOut size={15} strokeWidth={1.8} />
            </button>
          </div>
        ) : (
          <div className="flex items-center gap-2 rounded-xl border border-line bg-white p-2">
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-accent-soft text-xs font-semibold text-accent-deep ring-1 ring-accent/20">{initials}</span>
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-medium">{user.displayName}</p>
              <p className="text-[11px] text-slate-500">{roleLabel} · {user.email}</p>
            </div>
            <button type="button" onClick={onLogout} aria-label="Sign out" title="Sign out" className="grid h-8 w-8 place-items-center rounded-lg text-slate-500 transition-colors hover:bg-desk hover:text-accent-deep">
              <LogOut size={15} strokeWidth={1.8} />
            </button>
          </div>
        )}
      </div>
    </aside>
  );
}

function NavButton({ entry, active, collapsed, onSelect }: { entry: NavItem; active: boolean; collapsed: boolean; onSelect: (id: TabId) => void }) {
  const Icon = entry.icon;
  return (
    <button
      type="button"
      onClick={() => onSelect(entry.id)}
      aria-current={active ? "page" : undefined}
      title={collapsed ? entry.label : undefined}
      className={`group flex w-full items-center rounded-lg border text-sm transition-colors ${collapsed ? "justify-center px-0 py-2" : "gap-2.5 px-2.5 py-2"} ${active ? "border-accent/30 bg-accent-soft text-accent-deep shadow-sm" : "border-transparent text-slate-600 hover:border-line hover:bg-desk hover:text-accent-deep"}`}
    >
      <Icon size={17} strokeWidth={1.8} className={`shrink-0 ${active ? "text-accent-deep" : "text-slate-400 transition-colors group-hover:text-accent"}`} />
      {!collapsed && <span className="truncate font-medium">{entry.label}</span>}
      {!collapsed && entry.id === "panic" && <span className="ml-auto rounded-full bg-mark/70 px-1.5 py-0.5 text-[9px] font-semibold uppercase text-ink">SOS</span>}
    </button>
  );
}

function LearningCard({ selected, roleLabel, collapsed }: { selected: PassageSummary | null; roleLabel: string; collapsed: boolean }) {
  const cycle = selected?.currentCycle ?? 0;
  const percent = Math.min(100, Math.max(8, cycle * 25));
  if (collapsed) {
    return (
      <div className="relative mx-auto grid h-10 w-10 place-items-center rounded-xl border border-accent/20 bg-accent-soft text-accent-deep" title={`Learning now: ${selected?.chapterTitle ?? roleLabel}`}>
        <Sparkles size={17} strokeWidth={1.8} />
        <span className="absolute -bottom-1.5 -right-1.5 rounded-full bg-white px-1 text-[9px] font-semibold text-accent-deep ring-1 ring-accent/30">{cycle || "—"}/4</span>
      </div>
    );
  }
  return (
    <div className="rounded-xl border border-accent/20 bg-gradient-to-br from-accent-soft/80 to-white p-3">
      <div className="flex items-center gap-2">
        <span className="grid h-8 w-8 shrink-0 place-items-center rounded-lg bg-white/80 text-accent-deep ring-1 ring-accent/20"><Sparkles size={15} strokeWidth={1.8} /></span>
        <div className="min-w-0">
          <p className="text-[10px] font-semibold uppercase tracking-[0.16em] text-accent-deep/70">Learning now</p>
          <p className="truncate text-sm font-medium">{selected?.chapterTitle ?? roleLabel}</p>
        </div>
      </div>
      <div className="mt-2.5 flex items-center justify-between text-[11px] text-slate-600">
        <span>Cycle {cycle || "—"} of 4</span>
        <span>{selected?.nodeCount ?? 0} ideas</span>
      </div>
      <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-white/80" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={percent} aria-label="Current learning cycle">
        <div className="h-full rounded-full bg-accent transition-all" style={{ width: `${percent}%` }} />
      </div>
    </div>
  );
}
