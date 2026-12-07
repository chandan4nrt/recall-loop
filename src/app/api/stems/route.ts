import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { studentBloomDepth } from "@/lib/repo";
import { stemChipsFor } from "@/lib/stems";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    const user = await requireUser();
    const depth = await studentBloomDepth(user.id);
    return NextResponse.json({ bloomDepth: Math.round(depth * 10) / 10, stemChips: stemChipsFor(depth) });
  });
}
