/**
 * Paragraph coverage and question weight.
 * A question that covers every point of a paragraph (a paragraph with at least two points) is the strongest
 * kind of question, so it counts the most. Otherwise the weight grows with the share of points it covers.
 */
export type ParaNodes = { paragraphId: string; idx: number; nodeKeys: string[] };

export const COMPREHENSIVE_WEIGHT = 3;

export function questionWeight(covered: string[], paras: ParaNodes[]): { weight: number; comprehensive: boolean; fraction: number; paragraphIdx: number | null } {
  const have = new Set(covered);
  let best = { fraction: 0, idx: null as number | null, comprehensive: false };
  for (const p of paras) {
    if (!p.nodeKeys.length) continue;
    const hit = p.nodeKeys.filter((k) => have.has(k)).length;
    const fraction = hit / p.nodeKeys.length;
    const comprehensive = p.nodeKeys.length >= 2 && hit === p.nodeKeys.length;
    if (comprehensive && !best.comprehensive) best = { fraction, idx: p.idx, comprehensive };
    else if (!best.comprehensive && fraction > best.fraction) best = { fraction, idx: p.idx, comprehensive: false };
  }
  const weight = best.comprehensive ? COMPREHENSIVE_WEIGHT : Math.round((1 + best.fraction) * 100) / 100;
  return { weight, comprehensive: best.comprehensive, fraction: best.fraction, paragraphIdx: best.idx };
}

export type ParagraphCoverage = {
  paragraphId: string;
  idx: number;
  covered: string[];
  missed: string[];
  comprehensiveQuestionId: string | null;
};

/** Per paragraph: which points the student's questions touch, which they missed, and any single question that covers all. */
export function paragraphCoverage(paras: ParaNodes[], questions: { id: string; keys: string[] }[], titles: Map<string, string>): ParagraphCoverage[] {
  return paras
    .filter((p) => p.nodeKeys.length)
    .map((p) => {
      const touched = new Set(questions.flatMap((q) => q.keys));
      const covered = p.nodeKeys.filter((k) => touched.has(k));
      const missed = p.nodeKeys.filter((k) => !touched.has(k));
      const all = p.nodeKeys.length >= 2 ? questions.find((q) => p.nodeKeys.every((k) => q.keys.includes(k))) : undefined;
      const name = (k: string) => titles.get(k) ?? k;
      return { paragraphId: p.paragraphId, idx: p.idx, covered: covered.map(name), missed: missed.map(name), comprehensiveQuestionId: all?.id ?? null };
    });
}

/** Fallback when the model's mapping is missing: assign each idea to the paragraph that shares the most words. */
export function mapNodesByText(paragraphs: { text: string }[], nodes: { nodeKey: string; title: string; keywords: string[] }[]): Map<number, string[]> {
  const words = (s: string) => new Set((s.toLowerCase().match(/[\p{L}\p{N}]{4,}/gu) ?? []));
  const paraWords = paragraphs.map((p) => words(p.text));
  const out = new Map<number, string[]>();
  nodes.forEach((n, i) => {
    const nw = words(`${n.title} ${n.keywords.join(" ")}`);
    let best = -1;
    let bestScore = 0;
    paraWords.forEach((pw, pi) => {
      let hit = 0;
      for (const w of nw) if (pw.has(w)) hit++;
      if (hit > bestScore) {
        bestScore = hit;
        best = pi;
      }
    });
    if (best < 0) best = Math.min(paragraphs.length - 1, Math.floor((i * paragraphs.length) / Math.max(1, nodes.length)));
    out.set(best, [...(out.get(best) ?? []), n.nodeKey]);
  });
  return out;
}
