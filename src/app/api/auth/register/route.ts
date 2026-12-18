import { createHash, timingSafeEqual } from "node:crypto";
import { NextResponse } from "next/server";
import { handle, parseBody, rateLimited } from "@/lib/api";
import { createSession, hashPassword } from "@/lib/auth";
import { joinSection, resolveJoinCode, type JoinTarget } from "@/lib/classCodes";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { RegisterBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const digest = (s: string) => createHash("sha256").update(s).digest();

export async function POST(req: Request) {
  return handle(async () => {
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    if (rateLimited(`register:${ip}`, 10, 60 * 60_000)) throw new HttpError(429, "Too many sign-ups from this network. Try again later.");

    const p = await parseBody(req, RegisterBody);
    if (!p.ok) return p.res;
    const b = p.data;

    if (b.role === "teacher") {
      const code = process.env.TEACHER_SIGNUP_CODE;
      if (code) {
        if (!b.teacherCode || !timingSafeEqual(digest(b.teacherCode), digest(code))) throw new HttpError(403, "The teacher code is not correct.");
      } else {
        const t = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM users WHERE role = 'teacher' AND email IS NOT NULL`;
        if ((t[0]?.n ?? 0) > 0) throw new HttpError(403, "Teacher sign-up is closed.", "Ask the administrator to set TEACHER_SIGNUP_CODE.");
      }
    }

    if (b.role === "admin") {
      const code = process.env.ADMIN_SIGNUP_CODE;
      if (code) {
        if (!b.adminCode || !timingSafeEqual(digest(b.adminCode), digest(code))) throw new HttpError(403, "The admin code is not correct.");
      } else {
        const a = await sql<{ n: number }[]>`SELECT count(*)::int AS n FROM users WHERE role = 'admin' AND email IS NOT NULL`;
        if ((a[0]?.n ?? 0) > 0) throw new HttpError(403, "Admin sign-up is closed.", "Ask the administrator to set ADMIN_SIGNUP_CODE.");
      }
    }

    let joinTarget: JoinTarget | null = null;
    if (b.role === "student" && b.joinCode) {
      joinTarget = await resolveJoinCode(b.joinCode);
      if (!joinTarget) throw new HttpError(400, "That class or section code was not found.");
    }

    const hash = await hashPassword(b.password);
    let userId: string;
    try {
      const r = await sql<{ id: string }[]>`
        INSERT INTO users (display_name, email, password_hash, role) VALUES (${b.displayName}, ${b.email}, ${hash}, ${b.role}) RETURNING id`;
      userId = r[0].id;
    } catch (e) {
      if ((e as { code?: string }).code === "23505") throw new HttpError(409, "An account with that email already exists.");
      throw e;
    }
    if (joinTarget) await joinSection(joinTarget, userId);

    await createSession(userId);
    return NextResponse.json({ user: { id: userId, email: b.email, displayName: b.displayName, role: b.role } }, { status: 201 });
  });
}
