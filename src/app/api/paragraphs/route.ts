import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPassageAccess } from "@/lib/access";
import { handle, notFound, parseQuery } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { coverageFor, ensureEnrichment, ensureParagraphs } from "@/lib/enrichment";
import { getPassage } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Paragraph cards: text, tags, my confusion, class signals, cross-topic matches and coverage of ideas. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ passageId: z.string().uuid() }));
    if (!q.ok) return q.res;
    const passageId = q.data.passageId;
    await assertPassageAccess(user.id, passageId);
    const passage = await getPassage(passageId);
    if (!passage) return notFound("Passage");

    const paras = await ensureParagraphs(passage);
    await ensureEnrichment(passage).catch((e) => console.error("[enrich]", (e as Error).message));
    const ids = paras.map((p) => p.id);

    const [tags, mine, replyCounts, flags, comments, cross, coverage, classFaq] = await Promise.all([
      sql<{ paragraph_id: string; tag: string; source: string }[]>`SELECT paragraph_id, tag, source FROM paragraph_tags WHERE paragraph_id IN ${sql(ids)} ORDER BY created_at`,
      sql<{ id: string; paragraph_id: string; note: string; status: string; shared_with_teacher: boolean }[]>`SELECT id, paragraph_id, note, status, shared_with_teacher FROM confusions WHERE user_id = ${user.id} AND paragraph_id IN ${sql(ids)}`,
      sql<{ paragraph_id: string; n: number }[]>`
        SELECT c.paragraph_id, count(*)::int AS n FROM doubt_replies r JOIN confusions c ON c.id = r.confusion_id
        WHERE c.paragraph_id IN ${sql(ids)} AND (c.user_id = ${user.id}) GROUP BY c.paragraph_id`,
      sql<{ paragraph_id: string; n: number }[]>`
        SELECT c.paragraph_id, count(DISTINCT c.user_id)::int AS n FROM confusions c
        WHERE c.paragraph_id IN ${sql(ids)} AND c.status = 'open' AND c.user_id <> ${user.id}
          AND c.user_id IN (SELECT cm.student_id FROM class_members cm JOIN passage_classes pc ON pc.class_id = cm.class_id WHERE pc.passage_id = ${passageId})
        GROUP BY c.paragraph_id`,
      sql<{ paragraph_id: string; n: number }[]>`SELECT paragraph_id, count(*)::int AS n FROM comments WHERE paragraph_id IN ${sql(ids)} AND NOT hidden GROUP BY paragraph_id`,
      sql<{ src: string; paragraph_id: string; passage_id: string; title: string; chapter_title: string; tag: string }[]>`
        SELECT DISTINCT ON (a.paragraph_id, g.id) a.paragraph_id AS src, g.id AS paragraph_id, p.id AS passage_id, coalesce(nullif(p.title, ''), c.title) AS title, c.title AS chapter_title, a.tag
        FROM paragraph_tags a
        JOIN paragraph_tags b ON b.tag = a.tag AND b.paragraph_id <> a.paragraph_id
        JOIN paragraphs g ON g.id = b.paragraph_id JOIN passages p ON p.id = g.passage_id JOIN chapters c ON c.id = p.chapter_id
        WHERE a.paragraph_id IN ${sql(ids)} AND p.id <> ${passageId} AND can_view_passage(${user.id}, p.id)`,
      coverageFor(user.id, passageId),
      sql<{ paragraph_id: string; n: number }[]>`
        SELECT c.paragraph_id, count(*)::int AS n FROM doubt_replies r JOIN confusions c ON c.id = r.confusion_id
        WHERE c.paragraph_id IN ${sql(ids)} AND r.share_with_class GROUP BY c.paragraph_id`,
    ]);

    const by = <T extends { paragraph_id: string }>(rows: T[]) => new Map(rows.map((r) => [r.paragraph_id, r]));
    const mineBy = by(mine), replyBy = by(replyCounts), flagBy = by(flags), comBy = by(comments), faqBy = by(classFaq), covBy = new Map(coverage.map((c) => [c.paragraphId, c]));

    return NextResponse.json({
      passage: { id: passage.id, title: passage.title, chapterTitle: passage.chapterTitle, syllabusScope: passage.syllabusScope },
      isOwner: passage.id ? (await sql<{ ok: boolean }[]>`SELECT owner_id = ${user.id} AS ok FROM passages WHERE id = ${passageId}`)[0]?.ok ?? false : false,
      paragraphs: paras.map((p) => {
        const m = mineBy.get(p.id);
        const cov = covBy.get(p.id);
        return {
          id: p.id,
          idx: p.idx,
          text: p.text,
          important: p.important,
          tags: tags.filter((t) => t.paragraph_id === p.id).map((t) => ({ tag: t.tag, source: t.source })),
          confusion: m ? { id: m.id, note: m.note, status: m.status, shared: m.shared_with_teacher } : null,
          doubtsCount: (replyBy.get(p.id)?.n ?? 0) + (faqBy.get(p.id)?.n ?? 0),
          classmatesFlagged: flagBy.get(p.id)?.n ?? 0,
          commentCount: comBy.get(p.id)?.n ?? 0,
          alsoIn: cross.filter((c) => c.src === p.id).slice(0, 3).map((c) => ({ passageId: c.passage_id, title: c.title, chapterTitle: c.chapter_title, tag: c.tag })),
          coverage: cov ? { covered: cov.covered, missed: cov.missed, comprehensiveQuestionId: cov.comprehensiveQuestionId } : null,
        };
      }),
    });
  });
}
