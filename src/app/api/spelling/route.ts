import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPassageAccess } from "@/lib/access";
import { handle, notFound, parseBody, parseQuery } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { isSpelledRight, pickSpellingWords, type SpellStat } from "@/lib/leitner";
import { getPassage } from "@/lib/repo";
import { SpellingBody } from "@/lib/schemas";
import { tryAward } from "@/lib/streaks";
import { spellingCandidates } from "@/lib/words";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Spell bee: words from this passage's glossary, ideas and the student's dictionary. Hard and new words come first. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ passageId: z.string().uuid(), count: z.coerce.number().int().min(3).max(20).default(8) }));
    if (!q.ok) return q.res;
    await assertPassageAccess(user.id, q.data.passageId);
    const passage = await getPassage(q.data.passageId);
    if (!passage) return notFound("Passage");
    const cands = await spellingCandidates(user.id, passage);
    const st = await sql<{ term_norm: string; attempts: number; correct: number }[]>`SELECT term_norm, attempts, correct FROM spelling_stats WHERE user_id = ${user.id}`;
    const stats = new Map<string, SpellStat>(st.map((s) => [s.term_norm, { attempts: s.attempts, correct: s.correct }]));
    const words = pickSpellingWords(cands, stats, q.data.count);
    return NextResponse.json({ words: words.map((w) => ({ id: w.termNorm, word: w.term, clue: w.clue })), available: cands.length });
  });
}

/** Checks spellings on the server, updates which words are hard, and awards XP. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, SpellingBody);
    if (!p.ok) return p.res;
    if (!p.data.passageId) throw new HttpError(400, "Choose a passage.");
    await assertPassageAccess(user.id, p.data.passageId);
    const passage = await getPassage(p.data.passageId);
    if (!passage) return notFound("Passage");
    const byNorm = new Map((await spellingCandidates(user.id, passage)).map((c) => [c.termNorm, c]));
    const results = [];
    let correct = 0;
    for (const a of p.data.answers) {
      const c = byNorm.get(a.id);
      if (!c) continue;
      const ok = isSpelledRight(a.typed, c.term);
      if (ok) correct++;
      await sql`
        INSERT INTO spelling_stats (user_id, term_norm, term, attempts, correct) VALUES (${user.id}, ${c.termNorm}, ${c.term}, 1, ${ok ? 1 : 0})
        ON CONFLICT (user_id, term_norm) DO UPDATE SET attempts = spelling_stats.attempts + 1, correct = spelling_stats.correct + ${ok ? 1 : 0}, last_at = now()`;
      results.push({ id: a.id, word: c.term, typed: a.typed, correct: ok });
    }
    await tryAward(user.id, Math.min(30, 3 * correct + 2));
    return NextResponse.json({ results, correct, total: results.length });
  });
}
