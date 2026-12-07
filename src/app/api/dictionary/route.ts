import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPassageAccess } from "@/lib/access";
import { handle, notFound, parseBody, parseQuery } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { normTag, normTerm } from "@/lib/paragraphs";
import { getPassage } from "@/lib/repo";
import { DictAddBody } from "@/lib/schemas";
import { tryAward } from "@/lib/streaks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** My dictionary, filterable by scope (subject, chapter, topic) and text. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ scopeType: z.enum(["subject", "chapter", "topic"]).optional(), scopeKey: z.string().max(80).optional(), q: z.string().max(60).optional() }));
    if (!q.ok) return q.res;
    const { scopeType, scopeKey, q: text } = q.data;
    const rows = await sql<{ id: string; term: string; meaning: string; own_language_meaning: string; example: string; scope_type: string; scope_key: string; scope_label: string | null; passage_id: string | null; source: string }[]>`
      SELECT d.id, d.term, d.meaning, d.own_language_meaning, d.example, d.scope_type, d.scope_key, d.passage_id, d.source,
             CASE d.scope_type WHEN 'chapter' THEN (SELECT title FROM chapters WHERE id::text = d.scope_key) ELSE d.scope_key END AS scope_label
      FROM dictionary_entries d
      WHERE d.user_id = ${user.id}
        AND (${scopeType ?? null}::text IS NULL OR d.scope_type = ${scopeType ?? null})
        AND (${scopeKey ?? null}::text IS NULL OR d.scope_key = ${scopeKey ?? null})
        AND (${text ?? null}::text IS NULL OR d.term_norm LIKE ${`%${normTerm(text ?? "")}%`})
      ORDER BY d.term_norm LIMIT 500`;
    return NextResponse.json({
      entries: rows.map((r) => ({ id: r.id, term: r.term, meaning: r.meaning, ownLanguageMeaning: r.own_language_meaning, example: r.example, scopeType: r.scope_type, scopeKey: r.scope_key, scopeLabel: r.scope_label ?? r.scope_key, passageId: r.passage_id, source: r.source })),
    });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, DictAddBody);
    if (!p.ok) return p.res;
    const b = p.data;
    await assertPassageAccess(user.id, b.passageId);
    const passage = await getPassage(b.passageId);
    if (!passage) return notFound("Passage");
    const norm = normTerm(b.term);
    if (!norm) throw new HttpError(400, "Enter a word.");

    let scopeKey: string;
    if (b.scopeType === "subject") scopeKey = passage.syllabusScope;
    else if (b.scopeType === "chapter") scopeKey = passage.chapterId;
    else {
      scopeKey = normTag(b.topic ?? "");
      if (scopeKey.length < 2) throw new HttpError(400, "Choose a topic for this word.");
    }
    const r = await sql<{ id: string }[]>`
      INSERT INTO dictionary_entries (user_id, term, term_norm, meaning, own_language_meaning, example, scope_type, scope_key, passage_id)
      VALUES (${user.id}, ${b.term.trim()}, ${norm}, ${b.meaning}, ${b.ownLanguageMeaning}, ${b.example}, ${b.scopeType}, ${scopeKey}, ${b.passageId})
      ON CONFLICT (user_id, term_norm, scope_type, scope_key) DO UPDATE SET meaning = EXCLUDED.meaning, own_language_meaning = EXCLUDED.own_language_meaning, example = EXCLUDED.example, term = EXCLUDED.term
      RETURNING id`;
    await tryAward(user.id, 2);
    return NextResponse.json({ id: r[0].id }, { status: 201 });
  });
}
