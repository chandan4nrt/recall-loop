import { NextResponse } from "next/server";
import { handle, parseBody, rateLimited } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { joinSection, resolveJoinCode } from "@/lib/classCodes";
import { HttpError } from "@/lib/errors";
import { JoinClassBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser("student");
    if (rateLimited(`join:${user.id}`, 10, 60_000)) throw new HttpError(429, "Too many tries. Wait a minute.");
    const p = await parseBody(req, JoinClassBody);
    if (!p.ok) return p.res;
    const target = await resolveJoinCode(p.data.code);
    if (!target) throw new HttpError(404, "That class or section code was not found.");
    await joinSection(target, user.id);
    return NextResponse.json({ id: target.classId, name: target.className, section: target.sectionName });
  });
}
