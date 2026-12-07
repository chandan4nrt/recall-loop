import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  return handle(async () => {
    const user = await requireUser();
    await sql`UPDATE user_streaks SET notice = NULL WHERE user_id = ${user.id}`;
    return NextResponse.json({ ok: true });
  });
}
