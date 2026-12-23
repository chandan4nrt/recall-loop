import { NextResponse } from "next/server";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { ensureHintAssets, ensureNodes } from "@/lib/nodes";
import { ensureEnrichment, ensureMapping, ensureParagraphs } from "@/lib/enrichment";
import { getNodes, getPassage } from "@/lib/repo";
import { IngestBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const rows = await sql<
      { id: string; title: string; chapter_title: string; chapter_number: number; syllabus_scope: string; section_order: number; node_count: number; current_cycle: number | null; owned: boolean; hints_ready: boolean; classes: string[] | null; class_numbers: string[] | null }[]
    >`SELECT p.id, p.title, c.title AS chapter_title, c.chapter_number, p.syllabus_scope, p.section_order,
             (SELECT count(*)::int FROM knowledge_nodes n WHERE n.passage_id = p.id) AS node_count,
             pp.current_cycle,
             (p.owner_id = ${user.id}) AS owned,
             (SELECT count(*) >= 4 FROM hint_assets h WHERE h.passage_id = p.id) AS hints_ready,
             CASE WHEN p.owner_id = ${user.id} THEN
               (SELECT array_agg(cl.name ORDER BY cl.name) FROM passage_classes pc JOIN classes cl ON cl.id = pc.class_id WHERE pc.passage_id = p.id)
             END AS classes,
             (SELECT array_agg(DISTINCT cl.name ORDER BY cl.name) FROM (
                SELECT cl2.name FROM passage_classes pc JOIN classes cl2 ON cl2.id = pc.class_id WHERE pc.passage_id = p.id
                UNION
                SELECT cl3.name FROM chapters c2 JOIN book_classes bc ON bc.book_id = c2.book_id JOIN classes cl3 ON cl3.id = bc.class_id WHERE c2.id = c.id
              ) cl) AS class_numbers
      FROM passages p
      JOIN chapters c ON c.id = p.chapter_id
      LEFT JOIN passage_progress pp ON pp.passage_id = p.id AND pp.user_id = ${user.id}
      WHERE can_view_passage(${user.id}, p.id)
      ORDER BY c.chapter_order, p.section_order, p.created_at`;
    return NextResponse.json({
      passages: rows.map((r) => ({
        id: r.id,
        title: r.title,
        chapterTitle: r.chapter_title,
        chapterNumber: r.chapter_number,
        classNumbers: r.class_numbers ?? [],
        syllabusScope: r.syllabus_scope,
        sectionOrder: r.section_order,
        nodeCount: r.node_count,
        currentCycle: r.current_cycle ?? 1,
        ownedByMe: r.owned,
        hintsReady: r.hints_ready,
        classes: r.classes ?? [],
      })),
    });
  });
}

/** Ingest: create chapter + passage, extract and embed knowledge nodes, build the hint ladder. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, IngestBody);
    if (!p.ok) return p.res;
    const b = p.data;

    if (b.classIds?.length) {
      if (user.role !== "teacher") throw new HttpError(403, "Only teachers can assign passages to classes.");
      const mine = await sql<{ id: string }[]>`SELECT id FROM classes WHERE teacher_id = ${user.id} AND id IN ${sql(b.classIds)}`;
      if (mine.length !== new Set(b.classIds).size) throw new HttpError(404, "Class not found.");
    }

    const ch = await sql<{ id: string }[]>`
      INSERT INTO chapters (owner_id, title, syllabus_scope, chapter_order)
      VALUES (${user.id}, ${b.chapterTitle}, ${b.syllabusScope}, ${b.chapterOrder})
      ON CONFLICT (owner_id, title, syllabus_scope) DO UPDATE SET chapter_order = EXCLUDED.chapter_order
      RETURNING id`;
    const ps = await sql<{ id: string }[]>`
      INSERT INTO passages (owner_id, chapter_id, title, section_order, syllabus_scope, raw_text)
      VALUES (${user.id}, ${ch[0].id}, ${b.title}, ${b.sectionOrder}, ${b.syllabusScope}, ${b.rawText})
      RETURNING id`;

    const passage = await getPassage(ps[0].id);
    if (!passage) throw new Error("Passage could not be created");

    let nodes;
    try {
      nodes = await ensureNodes(passage);
    } catch (e) {
      await sql`DELETE FROM passages WHERE id = ${passage.id}`; // nothing usable without ideas
      throw e;
    }

    for (const cid of b.classIds ?? []) {
      await sql`INSERT INTO passage_classes (passage_id, class_id) VALUES (${passage.id}, ${cid}) ON CONFLICT DO NOTHING`;
    }

    // Paragraphs, glossary, tags and hints are bonuses: if the model stumbles the passage is still usable and they are retried later.
    let warning: string | undefined;
    try {
      await ensureParagraphs(passage);
      await ensureMapping(passage);
      await ensureEnrichment(passage);
    } catch (e) {
      warning = `The passage was added, but word meanings and topic tags could not be prepared yet (${(e as Error).message.slice(0, 120)}). They are retried when you open the Read tab.`;
    }
    try {
      await ensureHintAssets(passage, nodes, b.imageDataUrl);
    } catch (e) {
      warning = `${warning ? warning + " " : ""}Hints could not be built yet (${(e as Error).message.slice(0, 120)}). Press "Build hints" in the Library to try again.`;
    }
    return NextResponse.json({ passageId: passage.id, nodes: await getNodes(passage.id), warning }, { status: 201 });
  });
}
