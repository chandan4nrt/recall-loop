/** Fill-in-the-blanks built from a paragraph by code (no model): blank out key terms, deterministically. */
export type ClozeToken = { t: string } | { blank: number };
export type ClozeBlank = { id: number; answer: string; length: number; firstLetter: string };

const STOP = new Set("about after again against because before between during either every having itself might other should their there these those through under until which while would could cannot another".split(" "));

function fnv(s: string): number {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return h >>> 0;
}

const RATIO = { 1: 0.25, 2: 0.5, 3: 0.8 } as const;

export function buildCloze(text: string, terms: string[], level: 1 | 2 | 3, seed: string): { tokens: ClozeToken[]; blanks: ClozeBlank[] } {
  type Hit = { start: number; end: number; answer: string };
  const hits: Hit[] = [];
  const lower = text.toLowerCase();
  const boundary = /[\p{L}\p{N}]/u;
  const uniqueTerms = [...new Set(terms.map((t) => t.trim().toLowerCase()).filter((t) => t.length >= 3))].sort((a, b) => b.length - a.length);

  for (const term of uniqueTerms) {
    let from = 0;
    for (;;) {
      const i = lower.indexOf(term, from);
      if (i < 0) break;
      const before = i > 0 ? text[i - 1] : "";
      const after = text[i + term.length] ?? "";
      if (!(before && boundary.test(before)) && !(after && boundary.test(after)) && !hits.some((h) => i < h.end && i + term.length > h.start)) {
        hits.push({ start: i, end: i + term.length, answer: text.slice(i, i + term.length) });
      }
      from = i + term.length;
    }
  }
  if (hits.length < 2) {
    // fall back to long, uncommon words
    for (const m of text.matchAll(/[\p{L}]{7,}/gu)) {
      const w = m[0];
      if (STOP.has(w.toLowerCase()) || hits.some((h) => m.index! < h.end && m.index! + w.length > h.start)) continue;
      hits.push({ start: m.index!, end: m.index! + w.length, answer: w });
    }
  }

  const want = Math.max(1, Math.min(8, Math.ceil(hits.length * RATIO[level])));
  const chosen = [...hits].sort((a, b) => fnv(`${seed}:${a.answer.toLowerCase()}:${a.start}`) - fnv(`${seed}:${b.answer.toLowerCase()}:${b.start}`)).slice(0, want).sort((a, b) => a.start - b.start);

  const tokens: ClozeToken[] = [];
  const blanks: ClozeBlank[] = [];
  let pos = 0;
  chosen.forEach((h, k) => {
    if (h.start > pos) tokens.push({ t: text.slice(pos, h.start) });
    tokens.push({ blank: k });
    blanks.push({ id: k, answer: h.answer, length: h.answer.length, firstLetter: h.answer[0] });
    pos = h.end;
  });
  if (pos < text.length) tokens.push({ t: text.slice(pos) });
  return { tokens, blanks };
}
