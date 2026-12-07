import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPassageAccess } from "@/lib/access";
import { handle, parseBody, parseQuery } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { isFormat, normalizeQuestion } from "@/lib/grading";
import { maxDifficultyFor, saveQuestions } from "@/lib/bank";
import { BankCreateBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 120;

export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ passageId: z.string().uuid(), format: z.string().max(30).optional(), status: z.enum(["draft", "approved", "retired"]).optional() }));
    if (!q.ok) return q.res;
    await assertPassageAccess(user.id, q.data.passageId);
    const rows = await sql<
      { id: string; owner_id: string; source: string; format: string; bloom_level: string; difficulty: number; twist: string | null; prompt: string; options: unknown; answer: unknown; rubric: string[]; explanation: string; marks: number; status: string; flags: number; times_asked: number; score_sum: number; created_at: Date }[]
    >`SELECT id, owner_id, source, format, bloom_level, difficulty, twist, prompt, options, answer, rubric, explanation, marks, status, flags, times_asked, score_sum, created_at
      FROM question_bank
      WHERE passage_id = ${q.data.passageId} AND (owner_id = ${user.id} OR (source = 'teacher' AND status = 'approved'))
        AND (${q.data.format ?? null}::text IS NULL OR format = ${q.data.format ?? null})
        AND (${q.data.status ?? null}::text IS NULL OR status = ${q.data.status ?? null})
      ORDER BY created_at DESC LIMIT 300`;
    return NextResponse.json({
      maxDifficulty: await maxDifficultyFor(user),
      questions: rows.map((r) => {
        const mine = r.owner_id === user.id;
        return {
          id: r.id,
          mine,
          source: r.source,
          format: r.format,
          bloomLevel: r.bloom_level,
          difficulty: r.difficulty,
          twist: r.twist,
          prompt: r.prompt,
          options: r.options,
          marks: r.marks,
          status: r.status,
          flags: r.flags,
          timesAsked: r.times_asked,
          avgScore: r.times_asked ? r.score_sum / r.times_asked : null,
          // Answers are shown only to the person who owns the question.
          answer: mine ? r.answer : undefined,
          rubric: mine ? r.rubric : undefined,
          explanation: mine ? r.explanation : undefined,
        };
      }),
    });
  });
}

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, BankCreateBody);
    if (!p.ok) return p.res;
    const b = p.data;
    await assertPassageAccess(user.id, b.passageId);
    if (!isFormat(b.format.trim().toLowerCase())) throw new HttpError(400, "Unknown question format.");
    if (b.difficulty > (await maxDifficultyFor(user))) throw new HttpError(403, "That level unlocks as your questions get deeper.");
    const n = normalizeQuestion({ ...b });
    if (!n.ok) throw new HttpError(400, n.error);
    const r = await saveQuestions({
      ownerId: user.id,
      passageId: b.passageId,
      source: user.role === "teacher" ? "teacher" : "student",
      status: "approved",
      questions: [{ ...n.q, bloomLevel: b.bloomLevel, difficulty: b.difficulty, nodeKeys: [] }],
    });
    if (!r.saved.length) throw new HttpError(409, "A very similar question is already in the bank.");
    return NextResponse.json({ id: r.saved[0].id }, { status: 201 });
  });
}
