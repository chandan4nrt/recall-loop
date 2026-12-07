/** Leitner boxes for flashcards: a known card moves up and waits longer; a missed card goes back to box 1. */
export const BOX_DAYS = [0, 1, 3, 7, 16] as const;
export const nextBox = (box: number, knew: boolean) => (knew ? Math.min(5, box + 1) : 1);
export const daysUntilDue = (box: number) => BOX_DAYS[Math.min(5, Math.max(1, box)) - 1];

export type SpellCandidate = { termNorm: string; term: string; clue: string };
export type SpellStat = { attempts: number; correct: number };

/** Spelling words: single alphabetic words of 4+ letters. Hard ones (low accuracy) and unseen ones come first. */
export function pickSpellingWords(cands: SpellCandidate[], stats: Map<string, SpellStat>, count: number, rnd: () => number = Math.random): SpellCandidate[] {
  const ok = cands.filter((c) => /^\p{L}{4,}$/u.test(c.term.trim()));
  const seen = new Set<string>();
  const unique = ok.filter((c) => (seen.has(c.termNorm) ? false : (seen.add(c.termNorm), true)));
  const need = (c: SpellCandidate) => {
    const s = stats.get(c.termNorm);
    if (!s || s.attempts === 0) return 0.6;
    return 1 - s.correct / s.attempts; // 1 = always wrong
  };
  return unique
    .map((c) => ({ c, k: need(c) + rnd() * 0.2 }))
    .sort((a, b) => b.k - a.k)
    .slice(0, count)
    .map((x) => x.c);
}

export const isSpelledRight = (typed: string, word: string) => typed.normalize("NFC").trim().toLowerCase() === word.normalize("NFC").trim().toLowerCase();
