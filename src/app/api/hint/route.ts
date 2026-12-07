import { NextResponse } from "next/server";
import { z } from "zod";
import { assertPassageAccess } from "@/lib/access";
import { requireUser } from "@/lib/auth";
import { handle, parseBody, parseQuery } from "@/lib/api";
import { getPenaltyConfig } from "@/lib/penalties";
import { sql } from "@/lib/db";
import { HINT_LADDER, checkRequestedLevel, cumulativePenaltyPct, incrementalCostPct, marksFraction, type PenaltyConfig } from "@/lib/hints";
import { HintBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type AssetRow = { level: number; kind: string; payload: Record<string, unknown>; blanked_payload: Record<string, unknown> | null };

async function currentMax(userId: string, sessionId: string): Promise<number> {
  const r = await sql<{ max: number | null }[]>`SELECT max(level)::int AS max FROM hint_events WHERE session_id = ${sessionId} AND user_id = ${userId}`;
  return r[0]?.max ?? 0;
}

async function contentFor(userId: string, passageId: string, level: number, mutatedQuestionId?: string) {
  const rows = await sql<AssetRow[]>`SELECT level, kind, payload, blanked_payload FROM hint_assets WHERE passage_id = ${passageId} AND level = ${level}`;
  const a = rows[0];
  if (!a) return null;
  if (level === 1) {
    let cues = (a.payload.cues as { nodeKey: string; title: string; keywords: string[] }[]) ?? [];
    if (mutatedQuestionId) {
      const q = await sql<{ node_keys: string[] }[]>`SELECT node_keys FROM mutated_questions WHERE id = ${mutatedQuestionId} AND user_id = ${userId}`;
      const keys = q[0]?.node_keys ?? [];
      if (keys.length) cues = cues.filter((c) => keys.includes(c.nodeKey));
    }
    return { kind: a.kind, cues };
  }
  if (level === 4) return { kind: a.kind, svg: a.payload.svg, explanation: a.payload.explanation };
  const blanked = a.blanked_payload ?? a.payload;
  return { kind: a.kind, svg: blanked.svg, imageDataUrl: (blanked.imageDataUrl as string | null) ?? null };
}

function ladderState(max: number, cfg: PenaltyConfig) {
  return {
    maxLevel: max,
    totalPenaltyPct: cumulativePenaltyPct(max, cfg),
    marksFraction: marksFraction(max, cfg),
    ladder: HINT_LADDER.map((h) => ({
      level: h.level,
      label: h.label,
      unlocked: h.level <= max,
      costPct: h.level <= max ? 0 : incrementalCostPct(max, h.level, cfg),
      canUnlockNow: h.level === max + 1,
    })),
  };
}

/** Current ladder state for a session, including the content of already unlocked levels. */
export async function GET(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const q = parseQuery(req.url, z.object({ sessionId: z.string().uuid(), passageId: z.string().uuid(), mutatedQuestionId: z.string().uuid().optional() }));
    if (!q.ok) return q.res;
    await assertPassageAccess(user.id, q.data.passageId);
    const cfg = await getPenaltyConfig(user.id, q.data.passageId);
    const max = await currentMax(user.id, q.data.sessionId);
    const unlocked: Record<number, unknown> = {};
    for (let l = 1; l <= max; l++) unlocked[l] = await contentFor(user.id, q.data.passageId, l, q.data.mutatedQuestionId);
    return NextResponse.json({ ...ladderState(max, cfg), unlocked });
  });
}

/** Unlock a hint level. The server owns the penalty so the client cannot skip or hide it. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, HintBody);
    if (!p.ok) return p.res;
    const b = p.data;

    await assertPassageAccess(user.id, b.passageId);
    const cfg = await getPenaltyConfig(user.id, b.passageId);

    const max = await currentMax(user.id, b.sessionId);
    const check = checkRequestedLevel(max, b.level);
    if (!check.ok) return NextResponse.json({ error: check.reason, ...ladderState(max, cfg) }, { status: 409 });

    const content = await contentFor(user.id, b.passageId, b.level, b.mutatedQuestionId);
    if (!content) return NextResponse.json({ error: "Hints for this passage are not ready yet.", hint: "Ask whoever added the passage to press 'Build hints' in the Library." }, { status: 409 });

    let newMax = max;
    let charged = 0;
    if (!check.free) {
      charged = incrementalCostPct(max, b.level, cfg);
      await sql`
        INSERT INTO hint_events (user_id, session_id, passage_id, mutated_question_id, level, penalty_pct)
        VALUES (${user.id}, ${b.sessionId}, ${b.passageId}, ${b.mutatedQuestionId ?? null}, ${b.level}, ${cumulativePenaltyPct(b.level, cfg)})
        ON CONFLICT (session_id, level) DO NOTHING`;
      newMax = b.level;
    }
    return NextResponse.json({ level: b.level, chargedPct: charged, content, ...ladderState(newMax, cfg) });
  });
}
