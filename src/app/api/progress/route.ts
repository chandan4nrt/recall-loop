import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { getProgress, requestTz } from "@/lib/streaks";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Streak, XP, daily goal, badges, and chapters whose confidence dropped after a broken streak. */
export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    return NextResponse.json(await getProgress(user.id, await requestTz()));
  });
}
