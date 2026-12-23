const timezone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

export async function api<T>(url: string, init?: RequestInit): Promise<T> {
  const res = await fetch(url, { ...init, headers: { "x-timezone": timezone(), ...((init?.headers as Record<string, string> | undefined) ?? {}) } });
  const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
  if (!res.ok) {
    const msg = [data.error, data.hint].filter((x) => typeof x === "string").join(" ");
    throw new Error(msg || `Request failed (${res.status})`);
  }
  return data as T;
}

export const post = <T,>(url: string, body: unknown) =>
  api<T>(url, { method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) });

export type User = { id: string; email: string; displayName: string; role: "student" | "teacher" | "admin"; studentClass?: string | null };

/** crypto.randomUUID only exists in secure contexts (https or localhost). Fall back so the app also works on a LAN address. */
export const uuid = (): string =>
  typeof crypto !== "undefined" && "randomUUID" in crypto
    ? crypto.randomUUID()
    : "xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx".replace(/[xy]/g, (c) => {
        const r = (Math.random() * 16) | 0;
        return (c === "x" ? r : (r & 0x3) | 0x8).toString(16);
      });

export type PassageSummary = {
  id: string;
  title: string;
  chapterTitle: string;
  chapterNumber: number;
  classNumbers: string[];
  syllabusScope: string;
  sectionOrder: number;
  nodeCount: number;
  currentCycle: number;
  ownedByMe: boolean;
  hintsReady: boolean;
  classes: string[];
};

export type BookClass = { id: string; name: string; teacher: string | null };
export type BookSummary = {
  id: string;
  title: string;
  subject: string;
  author: string;
  status: "draft" | "published";
  totalChapters: number | null;
  chapters: number;
  pages: number;
  chapterList: { id: string; title: string; chapterNumber: number; chapterOrder: number; pages: number }[];
  classes: BookClass[];
};
export type ClassLite = { id: string; name: string; teacher: string | null };

export type Metrics = {
  gli: number;
  clbsState: "overloaded" | "optimal" | "underloaded";
  clbsLoad: number;
  ddts: number;
  composite: number;
};

export type Evaluation = {
  id: string;
  index: number;
  text: string;
  confidence: "low" | "medium" | "high";
  bloomLevel: string;
  bloomRank: number;
  coveredNodeKeys: string[];
  isFlawed: boolean;
  stuck: { isStuck: boolean; type: string; explanation: string };
  microScaffoldNudge: string;
  highConfidenceBlindSpot: boolean;
  validated: boolean;
};

export type Mutated = { id: string; cycleNumber: number; mutationType: string; promptText: string; dueAt: string; calibrationFlag: boolean };

export const pct = (x: number) => `${Math.round(x * 100)}%`;
