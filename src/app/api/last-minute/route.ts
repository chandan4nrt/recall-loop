import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseQuery } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { rankDoubts } from "@/lib/ranking";
import { effectiveConfidence } from "@/lib/streakLogic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Top 10, 20 or 50 doubts for last-minute revision, for one chapter or a whole subject. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ scope: z.enum(["chapter", "subject"]).default("subject"), key: z.string().max(120).optional(), limit: z.enum(["10", "20", "50"]).default("10") }));
    if (!q.ok) return q.res;
    const { scope, key } = q.data;
    const limit = Number(q.data.limit);

    const scopes = await sql<{ chapter_id: string; chapter_title: string; subject: string }[]>`
      SELECT DISTINCT c.id AS chapter_id, c.title AS chapter_title, p.syllabus_scope AS subject
      FROM passages p JOIN chapters c ON c.id = p.chapter_id WHERE can_view_passage(${user.id}, p.id) ORDER BY c.title`;
    const filterKey = key ?? null;

    const rows = await sql<
      { id: string; idx: number; text: string; important: boolean; passage_id: string; title: string; chapter_title: string; confusion_id: string | null; note: string | null; status: string | null; flagged_at: Date | null; class_flags: number; composite: number | null; penalty: number; blind_spots: number }[]
    >`SELECT g.id, g.idx, g.text, g.important, p.id AS passage_id, coalesce(nullif(p.title, ''), c.title) AS title, c.title AS chapter_title,
             cf.id AS confusion_id, cf.note, cf.status, cf.created_at AS flagged_at,
             (SELECT count(DISTINCT x.user_id)::int FROM confusions x WHERE x.paragraph_id = g.id AND x.status = 'open' AND x.user_id <> ${user.id}
                AND x.user_id IN (SELECT cm.student_id FROM class_members cm JOIN passage_classes pc ON pc.class_id = cm.class_id WHERE pc.passage_id = p.id)) AS class_flags,
             (SELECT t.composite_score FROM mastery_telemetry t WHERE t.user_id = ${user.id} AND t.passage_id = p.id ORDER BY t.created_at DESC LIMIT 1) AS composite,
             (SELECT coalesce(sum(pct), 0)::float FROM confidence_penalties cp WHERE cp.user_id = ${user.id} AND cp.passage_id = p.id AND cp.cleared_at IS NULL) AS penalty,
             (SELECT count(*)::int FROM student_questions s WHERE s.user_id = ${user.id} AND s.passage_id = p.id AND s.high_confidence_blind_spot) AS blind_spots
      FROM paragraphs g JOIN passages p ON p.id = g.passage_id JOIN chapters c ON c.id = p.chapter_id
      LEFT JOIN confusions cf ON cf.paragraph_id = g.id AND cf.user_id = ${user.id}
      WHERE can_view_passage(${user.id}, p.id)
        AND (${filterKey}::text IS NULL OR (${scope} = 'chapter' AND c.id::text = ${filterKey}) OR (${scope} = 'subject' AND p.syllabus_scope = ${filterKey}))`;

    const now = Date.now();
    const cands = rows.map((r) => ({
      ...r,
      paragraphId: r.id,
      ownOpen: r.status === "open",
      classFlags: r.class_flags,
      important: r.important,
      confidence: r.composite === null ? 50 : effectiveConfidence(r.composite, [r.penalty]),
      blindSpots: r.blind_spots,
      ageDays: r.flagged_at ? (now - new Date(r.flagged_at).getTime()) / 86_400_000 : 0,
    }));
    const top = rankDoubts(cands, limit);
    const ids = top.map((t) => t.id);

    const empty: never[] = [];
    const [replies, faq, tags, res, dict] = ids.length
      ? await Promise.all([
          sql<{ confusion_id: string; body: string; author_id: string }[]>`SELECT confusion_id, body, author_id FROM doubt_replies WHERE confusion_id IN ${sql(top.map((t) => t.confusion_id).filter((x): x is string => Boolean(x)).concat(["00000000-0000-0000-0000-000000000000"]))} ORDER BY created_at`,
          sql<{ paragraph_id: string; body: string }[]>`SELECT c.paragraph_id, r.body FROM doubt_replies r JOIN confusions c ON c.id = r.confusion_id WHERE c.paragraph_id IN ${sql(ids)} AND r.share_with_class ORDER BY r.created_at`,
          sql<{ paragraph_id: string; tag: string }[]>`SELECT paragraph_id, tag FROM paragraph_tags WHERE paragraph_id IN ${sql(ids)}`,
          sql<{ passage_id: string; tag: string | null; title: string; url: string; text_solution: string; start_sec: number | null; end_sec: number | null }[]>`SELECT passage_id, tag, title, url, text_solution, start_sec, end_sec FROM resources WHERE status = 'approved' AND passage_id IN ${sql([...new Set(top.map((t) => t.passage_id))])}`,
          sql<{ term: string; term_norm: string; meaning: string; own_language_meaning: string }[]>`SELECT term, term_norm, meaning, own_language_meaning FROM dictionary_entries WHERE user_id = ${user.id} LIMIT 500`,
        ])
      : [empty, empty, empty, empty, empty];

    return NextResponse.json({
      scopes: { subjects: [...new Set(scopes.map((s) => s.subject))], chapters: scopes.map((s) => ({ id: s.chapter_id, title: s.chapter_title, subject: s.subject })) },
      items: top.map((t) => {
        const myTags = tags.filter((x) => x.paragraph_id === t.id).map((x) => x.tag);
        const lower = t.text.toLowerCase();
        return {
          paragraphId: t.id,
          passageId: t.passage_id,
          passageTitle: t.title,
          chapterTitle: t.chapter_title,
          text: t.text,
          score: t.score,
          why: [t.ownOpen && "You flagged it", t.classFlags >= 2 && `${t.classFlags} classmates flagged it`, t.important && "Your teacher marked it important"].filter(Boolean),
          confusionId: t.confusion_id,
          note: t.note,
          answers: [...new Set([...replies.filter((r) => r.confusion_id === t.confusion_id).map((r) => r.body), ...faq.filter((f) => f.paragraph_id === t.id).map((f) => f.body)])].slice(0, 4),
          videos: res.filter((r) => r.passage_id === t.passage_id && (!r.tag || myTags.includes(r.tag))).slice(0, 3).map((r) => ({ title: r.title, url: r.url, textSolution: r.text_solution, startSec: r.start_sec, endSec: r.end_sec })),
          words: dict.filter((d) => d.term_norm && lower.includes(d.term_norm)).slice(0, 8).map((d) => ({ term: d.term, meaning: d.meaning, ownLanguageMeaning: d.own_language_meaning })),
        };
      }),
    });
  });
}
