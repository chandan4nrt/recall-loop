import { NextResponse } from "next/server";
import { handle, parseBody, rateLimited } from "@/lib/api";
import { burnPasswordCheck, createSession, verifyPassword } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { LoginBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return handle(async () => {
    const p = await parseBody(req, LoginBody);
    if (!p.ok) return p.res;
    const { email, password } = p.data;
    const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ?? "local";
    if (rateLimited(`login:${email}`, 8, 60_000) || rateLimited(`login-ip:${ip}`, 40, 60_000)) {
      throw new HttpError(429, "Too many attempts. Wait a minute and try again.");
    }

    const rows = await sql<{ id: string; display_name: string; role: "student" | "teacher" | "admin"; password_hash: string | null; disabled: boolean }[]>`
      SELECT id, display_name, role, password_hash, disabled FROM users WHERE lower(email) = ${email}`;
    const u = rows[0];
    if (!u?.password_hash) {
      await burnPasswordCheck(password);
      throw new HttpError(401, "Email or password is incorrect.");
    }
    if (!(await verifyPassword(password, u.password_hash))) throw new HttpError(401, "Email or password is incorrect.");

    if (u.disabled) throw new HttpError(403, "This account has been turned off.", "Ask your administrator.");
    await createSession(u.id);
    return NextResponse.json({ user: { id: u.id, email, displayName: u.display_name, role: u.role } });
  });
}
