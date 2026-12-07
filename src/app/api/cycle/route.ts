import { NextResponse } from "next/server";
import { assertPassageAccess } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { handle, notFound, parseBody } from "@/lib/api";
import { runAdvance } from "@/lib/graph/learningGraph";
import { getPassage } from "@/lib/repo";
import { CycleBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

/** Generates the mutated questions for the passage's current cycle (after the previous cycle was completed). */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, CycleBody);
    if (!p.ok) return p.res;
    await assertPassageAccess(user.id, p.data.passageId);
    if (!(await getPassage(p.data.passageId))) return notFound("Passage");

    const r = await runAdvance({ userId: user.id, passageId: p.data.passageId });
    if (!r.studentQuestions.length) {
      return NextResponse.json({ error: "Write and validate at least one question for this passage first." }, { status: 409 });
    }
    return NextResponse.json({ status: r.status, cycle: r.currentCycle, mutatedQuestions: r.mutatedQuestions, masteryMetrics: r.masteryMetrics, warnings: r.warnings });
  });
}
