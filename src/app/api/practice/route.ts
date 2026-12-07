import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPassageAccess } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { handle, parseQuery } from "@/lib/api";
import { sql } from "@/lib/db";
import { getCurrentCycle } from "@/lib/repo";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ passageId: z.string().uuid() }));
    if (!q.ok) return q.res;
    const passageId = q.data.passageId;
    await assertPassageAccess(user.id, passageId);

    const rows = await sql<
      { id: string; cycle_number: number; mutation_type: string; prompt_text: string; due_at: Date; calibration_flag: boolean; last_accuracy: number | null; attempts: number }[]
    >`SELECT m.id, m.cycle_number, m.mutation_type, m.prompt_text, m.due_at, m.calibration_flag,
             (SELECT r.accuracy * r.marks_fraction FROM review_events r WHERE r.mutated_question_id = m.id ORDER BY r.created_at DESC LIMIT 1) AS last_accuracy,
             (SELECT count(*)::int FROM review_events r WHERE r.mutated_question_id = m.id) AS attempts
      FROM mutated_questions m
      WHERE m.user_id = ${user.id} AND m.passage_id = ${passageId}
      ORDER BY m.cycle_number, m.due_at`;
    const cycle = await getCurrentCycle(user.id, passageId);
    const now = Date.now();
    return NextResponse.json({
      currentCycle: cycle,
      questions: rows.map((r) => ({
        id: r.id,
        cycleNumber: r.cycle_number,
        mutationType: r.mutation_type,
        promptText: r.prompt_text,
        dueAt: new Date(r.due_at).toISOString(),
        isDue: new Date(r.due_at).getTime() <= now,
        calibrationFlag: r.calibration_flag,
        lastScore: r.last_accuracy,
        attempts: r.attempts,
      })),
    });
  });
}
