import { sql } from "./db";
import { normTerm } from "./paragraphs";
import { getNodes, type PassageRow } from "./repo";
import type { SpellCandidate } from "./leitner";

/** Words for spelling and cloze: the passage glossary, idea keywords and titles, and the student's own dictionary. */
export async function termsForPassage(userId: string, passage: PassageRow): Promise<{ term: string; clue: string }[]> {
  const [glossary, nodes, mine] = await Promise.all([
    sql<{ term: string; meaning: string }[]>`SELECT term, meaning FROM passage_glossary WHERE passage_id = ${passage.id}`,
    getNodes(passage.id),
    sql<{ term: string; meaning: string }[]>`
      SELECT term, meaning FROM dictionary_entries WHERE user_id = ${userId}
        AND ((scope_type = 'chapter' AND scope_key = ${passage.chapterId}) OR (scope_type = 'subject' AND scope_key = ${passage.syllabusScope}) OR passage_id = ${passage.id})`,
  ]);
  return [
    ...mine.map((m) => ({ term: m.term, clue: m.meaning })),
    ...glossary.map((g) => ({ term: g.term, clue: g.meaning })),
    ...nodes.flatMap((n) => [{ term: n.title, clue: n.summary }, ...n.keywords.map((k) => ({ term: k, clue: n.summary }))]),
  ];
}

export async function spellingCandidates(userId: string, passage: PassageRow): Promise<SpellCandidate[]> {
  const terms = await termsForPassage(userId, passage);
  return terms.map((t) => ({ termNorm: normTerm(t.term), term: t.term.trim(), clue: t.clue })).filter((c) => c.termNorm);
}
