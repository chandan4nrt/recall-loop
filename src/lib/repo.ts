import { sql } from "./db";

export type PassageRow = {
  id: string;
  chapterId: string;
  chapterTitle: string;
  chapterOrder: number;
  sectionOrder: number;
  title: string;
  syllabusScope: string;
  rawText: string;
};

export type NodeRow = {
  id: string;
  nodeKey: string;
  title: string;
  summary: string;
  keywords: string[];
  prerequisiteKeys: string[];
  isCritical: boolean;
  orderIndex: number;
};

export async function getPassage(passageId: string): Promise<PassageRow | null> {
  const rows = await sql<
    { id: string; chapter_id: string; chapter_title: string; chapter_order: number; section_order: number; title: string; syllabus_scope: string; raw_text: string }[]
  >`SELECT p.id, p.chapter_id, c.title AS chapter_title, c.chapter_order, p.section_order, p.title, p.syllabus_scope, p.raw_text
    FROM passages p JOIN chapters c ON c.id = p.chapter_id WHERE p.id = ${passageId}`;
  const r = rows[0];
  if (!r) return null;
  return {
    id: r.id,
    chapterId: r.chapter_id,
    chapterTitle: r.chapter_title,
    chapterOrder: r.chapter_order,
    sectionOrder: r.section_order,
    title: r.title,
    syllabusScope: r.syllabus_scope,
    rawText: r.raw_text,
  };
}

export async function getNodes(passageId: string): Promise<NodeRow[]> {
  const rows = await sql<
    { id: string; node_key: string; title: string; summary: string; keywords: string[]; prerequisites: string[]; is_critical: boolean; order_index: number }[]
  >`SELECT id, node_key, title, summary, keywords, prerequisites, is_critical, order_index
    FROM knowledge_nodes WHERE passage_id = ${passageId} ORDER BY order_index`;
  return rows.map((r) => ({
    id: r.id,
    nodeKey: r.node_key,
    title: r.title,
    summary: r.summary,
    keywords: r.keywords,
    prerequisiteKeys: Array.isArray(r.prerequisites) ? r.prerequisites : [],
    isCritical: r.is_critical,
    orderIndex: r.order_index,
  }));
}

export async function getCurrentCycle(userId: string, passageId: string): Promise<number> {
  const rows = await sql<{ current_cycle: number }[]>`
    SELECT current_cycle FROM passage_progress WHERE user_id = ${userId} AND passage_id = ${passageId}`;
  return rows[0]?.current_cycle ?? 1;
}

export async function setCurrentCycle(userId: string, passageId: string, cycle: number) {
  await sql`
    INSERT INTO passage_progress (user_id, passage_id, current_cycle)
    VALUES (${userId}, ${passageId}, ${cycle})
    ON CONFLICT (user_id, passage_id) DO UPDATE SET current_cycle = EXCLUDED.current_cycle, updated_at = now()`;
}

/** Average Bloom rank of the student's last 10 questions (1 when there is no history). */
export async function studentBloomDepth(userId: string): Promise<number> {
  const rows = await sql<{ avg: number | null }[]>`
    SELECT avg(bloom_rank)::float AS avg FROM (
      SELECT bloom_rank FROM student_questions WHERE user_id = ${userId} ORDER BY created_at DESC LIMIT 10
    ) t`;
  return rows[0]?.avg ?? 1;
}
