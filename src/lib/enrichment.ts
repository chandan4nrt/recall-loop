import { sql, textArray } from "./db";
import { matchKey, studentSafe } from "./language";
import { chatJson } from "./ollama";
import { mapNodesByText, paragraphCoverage, type ParagraphCoverage, type ParaNodes } from "./coverage";
import { normTag, normTerm, splitParagraphs } from "./paragraphs";
import { getNodes, type PassageRow } from "./repo";
import { EnrichSchema } from "./schemas";

export type ParagraphRow = { id: string; idx: number; text: string; important: boolean };

export async function getParagraphs(passageId: string): Promise<ParagraphRow[]> {
  return sql<ParagraphRow[]>`SELECT id, idx, text, important FROM paragraphs WHERE passage_id = ${passageId} ORDER BY idx`;
}

export async function ensureParagraphs(passage: PassageRow): Promise<ParagraphRow[]> {
  const have = await getParagraphs(passage.id);
  if (have.length) return have;
  const parts = splitParagraphs(passage.rawText);
  for (let i = 0; i < parts.length; i++) {
    await sql`INSERT INTO paragraphs (passage_id, idx, text) VALUES (${passage.id}, ${i}, ${parts[i]}) ON CONFLICT (passage_id, idx) DO NOTHING`;
  }
  return getParagraphs(passage.id);
}

export async function resetParagraphData(passageIds: string[]): Promise<void> {
  const ids = [...new Set(passageIds.filter(Boolean))];
  if (ids.length === 0) return;
  await sql`DELETE FROM paragraphs WHERE passage_id IN ${sql(ids)}`;
  await sql`DELETE FROM passage_glossary WHERE passage_id IN ${sql(ids)}`;
  await sql`UPDATE passages SET enriched_at = NULL WHERE id IN ${sql(ids)}`;
}

/** Cheap, model-free mapping of ideas to paragraphs so coverage works even before enrichment runs. */
export async function ensureMapping(passage: PassageRow): Promise<void> {
  const paras = await ensureParagraphs(passage);
  const have = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM paragraph_nodes pn JOIN paragraphs g ON g.id = pn.paragraph_id WHERE g.passage_id = ${passage.id}`;
  if ((have[0]?.n ?? 0) > 0) return;
  const nodes = await getNodes(passage.id);
  if (!nodes.length || !paras.length) return;
  const map = mapNodesByText(paras, nodes);
  for (const [pi, keys] of map) {
    for (const k of keys) {
      const node = nodes.find((n) => n.nodeKey === k);
      if (node) await sql`INSERT INTO paragraph_nodes (paragraph_id, node_id) VALUES (${paras[pi].id}, ${node.id}) ON CONFLICT DO NOTHING`;
    }
  }
}

const cooldown = new Map<string, number>();

export function clearEnrichmentCooldown(passageIds: string[]) {
  for (const id of passageIds) cooldown.delete(id);
}

/** One model call: glossary, topic tags per paragraph, and which ideas each paragraph contains. Safe to retry. */
export async function ensureEnrichment(passage: PassageRow): Promise<void> {
  await ensureMapping(passage);
  const done = await sql<{ enriched_at: Date | null }[]>`SELECT enriched_at FROM passages WHERE id = ${passage.id}`;
  if (done[0]?.enriched_at) return;
  if ((cooldown.get(passage.id) ?? 0) > Date.now()) return;
  cooldown.set(passage.id, Date.now() + 5 * 60_000);

  const paras = await getParagraphs(passage.id);
  const nodes = await getNodes(passage.id);
  const items = nodes.map((n) => ({ key: n.nodeKey, title: n.title }));

  const out = await chatJson({
    system:
      "You prepare study aids for a passage. (1) glossary: up to 12 hard or key words from the passage, each with a one-sentence meaning in plain words that fits how the passage uses it. " +
      "(2) paragraphTags: for each paragraph index, one to three short lowercase topic tags (2 to 3 words). Reuse the same wording for the same topic across paragraphs. " +
      "(3) paragraphNodes: for each paragraph index, the ideaKey of every idea that paragraph contains (use only the ideaKey values provided). " +
      "Write for a student; never mention nodes, ids or keys in the glossary text.",
    user: JSON.stringify({ paragraphs: paras.map((p) => ({ index: p.idx, text: p.text })), ideas: nodes.map((n) => ({ ideaKey: n.nodeKey, title: n.title })) }, null, 1),
    schema: EnrichSchema,
    temperature: 0,
  });

  for (const g of out.glossary.slice(0, 15)) {
    const norm = normTerm(g.term);
    const meaning = studentSafe(g.meaning).slice(0, 300);
    if (norm && meaning) await sql`INSERT INTO passage_glossary (passage_id, term_norm, term, meaning) VALUES (${passage.id}, ${norm}, ${g.term.trim().slice(0, 60)}, ${meaning}) ON CONFLICT DO NOTHING`;
  }
  for (const pt of out.paragraphTags) {
    const para = paras.find((p) => p.idx === pt.index);
    if (!para) continue;
    for (const t of [...new Set(pt.tags.map(normTag).filter((t) => t.length >= 2))].slice(0, 3)) {
      await sql`INSERT INTO paragraph_tags (paragraph_id, tag, source) VALUES (${para.id}, ${t}, 'ai') ON CONFLICT DO NOTHING`;
    }
  }
  for (const pn of out.paragraphNodes) {
    const para = paras.find((p) => p.idx === pn.index);
    const keys = [...new Set(pn.nodeKeys.map((k) => matchKey(k, items)).filter((k): k is string => Boolean(k)))];
    if (!para || !keys.length) continue;
    await sql`DELETE FROM paragraph_nodes WHERE paragraph_id = ${para.id}`;
    for (const k of keys) {
      const node = nodes.find((n) => n.nodeKey === k)!;
      await sql`INSERT INTO paragraph_nodes (paragraph_id, node_id) VALUES (${para.id}, ${node.id}) ON CONFLICT DO NOTHING`;
    }
  }
  await sql`UPDATE passages SET enriched_at = now() WHERE id = ${passage.id}`;
}

export async function paragraphNodeSets(passageId: string): Promise<ParaNodes[]> {
  const rows = await sql<{ id: string; idx: number; keys: string[] }[]>`
    SELECT g.id, g.idx, array_agg(n.node_key ORDER BY n.order_index) AS keys
    FROM paragraphs g
    JOIN paragraph_nodes pn ON pn.paragraph_id = g.id
    JOIN knowledge_nodes n ON n.id = pn.node_id
    WHERE g.passage_id = ${passageId}
    GROUP BY g.id, g.idx ORDER BY g.idx`;
  return rows.map((r) => ({ paragraphId: r.id, idx: r.idx, nodeKeys: r.keys }));
}

/** Per paragraph: which points the student's accepted questions covered and which they missed. */
export async function coverageFor(userId: string, passageId: string): Promise<ParagraphCoverage[]> {
  const [paras, qs, nodes] = await Promise.all([
    paragraphNodeSets(passageId),
    sql<{ id: string; covered_node_keys: string[] }[]>`SELECT id, covered_node_keys FROM student_questions WHERE user_id = ${userId} AND passage_id = ${passageId} AND validated`,
    getNodes(passageId),
  ]);
  return paragraphCoverage(paras, qs.map((q) => ({ id: q.id, keys: q.covered_node_keys })), new Map(nodes.map((n) => [n.nodeKey, n.title])));
}

export { textArray };
