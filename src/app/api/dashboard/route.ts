import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPassageAccess } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { handle, parseQuery } from "@/lib/api";
import { sql } from "@/lib/db";
import { studentBloomDepth } from "@/lib/repo";
import { effectiveConfidence } from "@/lib/streakLogic";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ passageId: z.string().uuid().optional() }));
    if (!q.ok) return q.res;

    const overview = await sql<
      {
        id: string;
        title: string;
        chapter_title: string;
        current_cycle: number | null;
        due_count: number;
        blind_spots: number;
        gli: number | null;
        ddts: number | null;
        clbs_state: string | null;
        composite_score: number | null;
        penalty: number;
      }[]
    >`SELECT p.id, p.title, c.title AS chapter_title, pp.current_cycle,
             (SELECT count(*)::int FROM mutated_questions m WHERE m.passage_id = p.id AND m.user_id = ${user.id} AND m.due_at <= now()) AS due_count,
             (SELECT count(*)::int FROM student_questions s WHERE s.passage_id = p.id AND s.user_id = ${user.id} AND s.high_confidence_blind_spot) AS blind_spots,
             t.gli, t.ddts, t.clbs_state, t.composite_score,
             (SELECT coalesce(sum(cp.pct), 0)::float FROM confidence_penalties cp WHERE cp.user_id = ${user.id} AND cp.passage_id = p.id AND cp.cleared_at IS NULL) AS penalty
      FROM passages p
      JOIN chapters c ON c.id = p.chapter_id
      LEFT JOIN passage_progress pp ON pp.passage_id = p.id AND pp.user_id = ${user.id}
      LEFT JOIN LATERAL (
        SELECT gli, ddts, clbs_state, composite_score FROM mastery_telemetry
        WHERE passage_id = p.id AND user_id = ${user.id} ORDER BY created_at DESC LIMIT 1
      ) t ON true
      WHERE can_view_passage(${user.id}, p.id)
      ORDER BY c.chapter_order, p.section_order`;

    if (q.data.passageId) await assertPassageAccess(user.id, q.data.passageId);
    let history: { createdAt: string; composite: number; gli: number; ddts: number; clbsState: string }[] = [];
    if (q.data.passageId) {
      const h = await sql<{ created_at: Date; composite_score: number; gli: number; ddts: number; clbs_state: string }[]>`
        SELECT created_at, composite_score, gli, ddts, clbs_state FROM mastery_telemetry
        WHERE user_id = ${user.id} AND passage_id = ${q.data.passageId} ORDER BY created_at DESC LIMIT 30`;
      history = h
        .reverse()
        .map((r) => ({ createdAt: new Date(r.created_at).toISOString(), composite: r.composite_score, gli: r.gli, ddts: r.ddts, clbsState: r.clbs_state }));
    }

    const cal = await sql<{ high: number; flagged: number }[]>`
      SELECT count(*) FILTER (WHERE confidence = 'high')::int AS high,
             count(*) FILTER (WHERE high_confidence_blind_spot)::int AS flagged
      FROM student_questions WHERE user_id = ${user.id}`;

    return NextResponse.json({
      bloomDepth: Math.round((await studentBloomDepth(user.id)) * 10) / 10,
      calibration: { highConfidenceQuestions: cal[0]?.high ?? 0, blindSpots: cal[0]?.flagged ?? 0 },
      passages: overview.map((r) => ({
        id: r.id,
        title: r.title || r.chapter_title,
        chapterTitle: r.chapter_title,
        currentCycle: r.current_cycle ?? 1,
        dueCount: r.due_count,
        blindSpots: r.blind_spots,
        penaltyPct: r.penalty,
        effective: r.composite_score === null ? null : effectiveConfidence(r.composite_score, [r.penalty]),
        latest: r.composite_score === null ? null : { gli: r.gli, ddts: r.ddts, clbsState: r.clbs_state, composite: r.composite_score },
      })),
      history,
    });
  });
}
