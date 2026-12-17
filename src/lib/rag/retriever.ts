import type postgres from "postgres";
import { sql, toVector } from "../db";
import { embedTexts } from "../ollama";

export type RetrievedNode = {
  id: string;
  nodeKey: string;
  title: string;
  summary: string;
  chapterId: string;
  chapterTitle: string;
  distance: number;
};

export async function embedQuery(text: string): Promise<number[]> {
  const [v] = await embedTexts([text.slice(0, 2000)], "query");
  return v;
}

/** Enables iterative filtered HNSW scans where supported (pgvector >= 0.8); older versions just skip it. */
async function enableIterativeScan(tx: postgres.TransactionSql) {
  try {
    await tx.savepoint(async (sp) => {
      await sp`SET LOCAL hnsw.iterative_scan = relaxed_order`;
    });
  } catch {
    /* pgvector < 0.8: filtered queries may return fewer rows than LIMIT */
  }
}

type Row = {
  id: string;
  node_key: string;
  title: string;
  summary: string;
  chapter_id: string;
  chapter_title: string;
  distance: number;
};

const map = (r: Row): RetrievedNode => ({
  id: r.id,
  nodeKey: r.node_key,
  title: r.title,
  summary: r.summary,
  chapterId: r.chapter_id,
  chapterTitle: r.chapter_title,
  distance: Number(r.distance),
});

/**
 * Prerequisite nodes: same syllabus scope, strictly earlier in (chapter_order, section_order).
 * `hnsw.iterative_scan` (pgvector >= 0.8) keeps filtered HNSW queries from returning too few rows.
 */
//findPrerequisiteNodes() asks: What should the student know before learning this?
export async function findPrerequisiteNodes(args: {
  userId: string;
  embedding: number[];
  syllabusScope: string;
  chapterOrder: number;
  sectionOrder: number;
  passageId: string;
  limit?: number;
}): Promise<RetrievedNode[]> {
  const vec = toVector(args.embedding);
  const rows = await sql.begin(async (tx) => {
    await enableIterativeScan(tx);
    return tx<Row[]>`
      SELECT n.id, n.node_key, n.title, n.summary, n.chapter_id, c.title AS chapter_title,
             (n.embedding <=> ${vec}::vector) AS distance
      FROM knowledge_nodes n
      JOIN passages p ON p.id = n.passage_id
      JOIN chapters c ON c.id = n.chapter_id
      WHERE n.syllabus_scope = ${args.syllabusScope}
        AND n.passage_id <> ${args.passageId}
        AND can_view_passage(${args.userId}, n.passage_id)
        AND (c.chapter_order, p.section_order) < (${args.chapterOrder}, ${args.sectionOrder})
      ORDER BY n.embedding <=> ${vec}::vector
      LIMIT ${args.limit ?? 5}`;
  });
  return rows.map(map);
}

/** Look-alike nodes from other chapters in the same scope, for cross-concept synthesis and confusion pairs. */
//findCrossChapterNodes() asks: What similar concepts have been taught elsewhere that can help the student understand this concept more deeply?
export async function findCrossChapterNodes(args: {
  userId: string;
  embedding: number[];
  syllabusScope: string;
  chapterId: string;
  limit?: number;
}): Promise<RetrievedNode[]> {
  const vec = toVector(args.embedding);
  const rows = await sql.begin(async (tx) => {
    await enableIterativeScan(tx);
    return tx<Row[]>`
      SELECT n.id, n.node_key, n.title, n.summary, n.chapter_id, c.title AS chapter_title,
             (n.embedding <=> ${vec}::vector) AS distance
      FROM knowledge_nodes n
      JOIN chapters c ON c.id = n.chapter_id
      WHERE n.syllabus_scope = ${args.syllabusScope}
        AND n.chapter_id <> ${args.chapterId}
        AND can_view_passage(${args.userId}, n.passage_id)
      ORDER BY n.embedding <=> ${vec}::vector
      LIMIT ${args.limit ?? 5}`;
  });
  return rows.map(map);
}
