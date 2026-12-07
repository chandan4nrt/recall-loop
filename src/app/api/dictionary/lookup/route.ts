import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPassageAccess, loadParagraph } from "@/lib/access";
import { handle, notFound, parseQuery } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { normTerm } from "@/lib/paragraphs";
import { getPassage } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Tap a word: my own meaning first (topic, then chapter, then subject), then the passage glossary. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ passageId: z.string().uuid(), paragraphId: z.string().uuid().optional(), word: z.string().min(1).max(60) }));
    if (!q.ok) return q.res;
    await assertPassageAccess(user.id, q.data.passageId);
    const passage = await getPassage(q.data.passageId);
    if (!passage) return notFound("Passage");
    const norm = normTerm(q.data.word);
    let topics: string[] = [];
    if (q.data.paragraphId) {
      const para = await loadParagraph(user.id, q.data.paragraphId);
      topics = (await sql<{ tag: string }[]>`SELECT tag FROM paragraph_tags WHERE paragraph_id = ${para.id}`).map((t) => t.tag);
    }
    const mine = await sql<{ id: string; term: string; meaning: string; own_language_meaning: string; example: string; scope_type: string; scope_key: string }[]>`
      SELECT id, term, meaning, own_language_meaning, example, scope_type, scope_key FROM dictionary_entries
      WHERE user_id = ${user.id} AND term_norm = ${norm}
        AND ((scope_type = 'topic' AND scope_key = ANY(${sql.array(topics, 1009)})) OR (scope_type = 'chapter' AND scope_key = ${passage.chapterId}) OR (scope_type = 'subject' AND scope_key = ${passage.syllabusScope}))
      ORDER BY CASE scope_type WHEN 'topic' THEN 1 WHEN 'chapter' THEN 2 ELSE 3 END`;
    const glossary = await sql<{ term: string; meaning: string; example: string; source: string }[]>`SELECT term, meaning, example, source FROM passage_glossary WHERE passage_id = ${passage.id} AND term_norm = ${norm}`;
    return NextResponse.json({
      term: q.data.word,
      mine: mine.map((m) => ({ id: m.id, term: m.term, meaning: m.meaning, ownLanguageMeaning: m.own_language_meaning, example: m.example, scopeType: m.scope_type })),
      glossary: glossary[0] ? { term: glossary[0].term, meaning: glossary[0].meaning, example: glossary[0].example, source: glossary[0].source } : null,
    });
  });
}
