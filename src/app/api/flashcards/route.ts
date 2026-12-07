import { NextResponse } from "next/server";
import { z } from "zod";
import { handle, parseBody, parseQuery } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { daysUntilDue, nextBox } from "@/lib/leitner";
import { FlashcardReviewBody } from "@/lib/schemas";
import { tryAward } from "@/lib/streaks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Card = { key: string; front: string; back: string; extra: string; source: string };

/** Flashcards from my dictionary and from the key ideas of chapters I can see, on a Leitner schedule. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ passageId: z.string().uuid().optional(), limit: z.coerce.number().int().min(1).max(50).default(20) }));
    if (!q.ok) return q.res;
    const pid = q.data.passageId ?? null;

    const dict = await sql<{ id: string; term: string; meaning: string; own_language_meaning: string; example: string }[]>`
      SELECT d.id, d.term, d.meaning, d.own_language_meaning, d.example FROM dictionary_entries d
      WHERE d.user_id = ${user.id} AND (${pid}::uuid IS NULL OR d.passage_id = ${pid} OR EXISTS (
        SELECT 1 FROM passages p WHERE p.id = ${pid} AND ((d.scope_type = 'chapter' AND d.scope_key = p.chapter_id::text) OR (d.scope_type = 'subject' AND d.scope_key = p.syllabus_scope))))`;
    const nodes = await sql<{ id: string; title: string; summary: string; keywords: string[] }[]>`
      SELECT n.id, n.title, n.summary, n.keywords FROM knowledge_nodes n
      WHERE can_view_passage(${user.id}, n.passage_id) AND (${pid}::uuid IS NULL OR n.passage_id = ${pid}) LIMIT 200`;
    const cards: Card[] = [
      ...dict.map((d) => ({ key: `dict:${d.id}`, front: d.term, back: d.meaning, extra: [d.own_language_meaning, d.example].filter(Boolean).join(" · "), source: "My dictionary" })),
      ...nodes.map((n) => ({ key: `node:${n.id}`, front: n.title, back: n.summary, extra: n.keywords.join(", "), source: "Key idea" })),
    ];
    const state = await sql<{ card_key: string; box: number; due_at: Date }[]>`SELECT card_key, box, due_at FROM flashcard_state WHERE user_id = ${user.id}`;
    const st = new Map(state.map((s) => [s.card_key, s]));
    const now = Date.now();
    const due = cards
      .map((c) => ({ c, s: st.get(c.key) }))
      .filter(({ s }) => !s || new Date(s.due_at).getTime() <= now)
      .sort((a, b) => (a.s?.box ?? 0) - (b.s?.box ?? 0));
    return NextResponse.json({ total: cards.length, due: due.length, cards: due.slice(0, q.data.limit).map(({ c, s }) => ({ ...c, box: s?.box ?? 1 })) });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, FlashcardReviewBody);
    if (!p.ok) return p.res;
    const [kind, id] = p.data.cardKey.split(":");
    const ok =
      kind === "dict"
        ? (await sql`SELECT 1 FROM dictionary_entries WHERE id = ${id} AND user_id = ${user.id}`).length > 0
        : kind === "node"
          ? (await sql`SELECT 1 FROM knowledge_nodes WHERE id = ${id} AND can_view_passage(${user.id}, passage_id)`).length > 0
          : false;
    if (!ok || !z.string().uuid().safeParse(id).success) throw new HttpError(404, "Card not found.");
    const cur = await sql<{ box: number }[]>`SELECT box FROM flashcard_state WHERE user_id = ${user.id} AND card_key = ${p.data.cardKey}`;
    const box = nextBox(cur[0]?.box ?? 1, p.data.knew);
    const days = daysUntilDue(box);
    await sql`
      INSERT INTO flashcard_state (user_id, card_key, box, due_at, seen, last_result) VALUES (${user.id}, ${p.data.cardKey}, ${box}, now() + (${days} * interval '1 day'), 1, ${p.data.knew})
      ON CONFLICT (user_id, card_key) DO UPDATE SET box = EXCLUDED.box, due_at = EXCLUDED.due_at, seen = flashcard_state.seen + 1, last_result = EXCLUDED.last_result`;
    await tryAward(user.id, 1);
    return NextResponse.json({ box, dueInDays: days });
  });
}
