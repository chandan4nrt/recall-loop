import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { getCurrentUser } from "@/lib/auth";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => NextResponse.json({ user: await getCurrentUser() }));
}
