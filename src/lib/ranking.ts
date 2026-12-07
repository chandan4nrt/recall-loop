/** Ranks paragraphs for the last-minute doubts list. Pure so it can be tested. */
export type DoubtCandidate = {
  paragraphId: string;
  ownOpen: boolean; // the student flagged it and has not resolved it
  classFlags: number; // classmates who flagged it (anonymous)
  important: boolean; // the teacher marked it
  confidence: number; // 0..100 effective confidence for the passage
  blindSpots: number; // passage-level blind-spot count
  ageDays: number; // days since the student flagged it (0 when not flagged)
};

export function scoreDoubt(c: DoubtCandidate): number {
  const own = c.ownOpen ? 4 : 0;
  const crowd = (Math.min(c.classFlags, 10) / 10) * 3;
  const teacher = c.important ? 3 : 0;
  const weak = (1 - Math.min(100, Math.max(0, c.confidence)) / 100) * 2;
  const blind = Math.min(c.blindSpots, 3) / 3;
  const recency = c.ownOpen ? Math.max(0, 1 - c.ageDays / 30) * 0.5 : 0;
  return Math.round((own + crowd + teacher + weak + blind + recency) * 1000) / 1000;
}

export function rankDoubts<T extends DoubtCandidate>(cands: T[], limit: number): (T & { score: number })[] {
  return cands
    .filter((c) => c.ownOpen || c.classFlags >= 2 || c.important)
    .map((c) => ({ ...c, score: scoreDoubt(c) }))
    .sort((a, b) => b.score - a.score || a.paragraphId.localeCompare(b.paragraphId))
    .slice(0, limit);
}
