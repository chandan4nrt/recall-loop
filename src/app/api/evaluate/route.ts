import { NextResponse } from "next/server";
import { assertPassageAccess } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { handle, notFound, parseBody } from "@/lib/api";
import { runAuthoring } from "@/lib/graph/learningGraph";
import { getPassage } from "@/lib/repo";
import { questionWeight } from "@/lib/coverage";
import { coverageFor, ensureMapping, paragraphNodeSets } from "@/lib/enrichment";
import { ensureDay4Quiz } from "@/lib/schedule";
import { tryAward } from "@/lib/streaks";
import { EvaluateBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, EvaluateBody);
    if (!p.ok) return p.res;
    const b = p.data;
    await assertPassageAccess(user.id, b.passageId);
    const passage = await getPassage(b.passageId);
    if (!passage) return notFound("Passage");
    await ensureMapping(passage).catch(() => undefined);

    const r = await runAuthoring({
      userId: user.id,
      passageId: b.passageId,
      questions: b.questions.map((q) => ({ text: q.text, confidence: q.confidence, anchorHook: q.anchorHook, visualSkeleton: q.visualSkeleton })),
      delayedMode: b.delayedMode,
      session: b.session,
    });

    const paras = await paragraphNodeSets(passage.id);
    const evaluations = r.evaluations.map((e) => {
      const w = questionWeight(e.coveredNodeKeys, paras);
      return { ...e, weight: w.weight, comprehensive: w.comprehensive };
    });
    if (r.status === "validated") await ensureDay4Quiz(user.id, passage.id, passage.title || passage.chapterTitle).catch((e) => console.error("[schedule]", e));
    await tryAward(user.id, evaluations.filter((e) => e.validated).length * 5 + evaluations.filter((e) => e.validated && e.comprehensive).length * 10);

    return NextResponse.json({
      status: r.status,
      evaluations,
      paragraphCoverage: await coverageFor(user.id, passage.id),
      missingNodePrompts: r.missingNodePrompts,
      quality: r.quality,
      stemChips: r.stemChips,
      mutatedQuestions: r.mutatedQuestions,
      masteryMetrics: r.masteryMetrics,
      warnings: r.warnings,
    });
  });
}
