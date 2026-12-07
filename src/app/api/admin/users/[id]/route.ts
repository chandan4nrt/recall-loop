import { NextResponse } from "next/server";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { AdminUserPatchBody } from "@/lib/schemas";
import { audit } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Change someone's role or turn their account off. Admins cannot change themselves. */
export async function PATCH(req: Request, ctx: { params: Promise<{ id: string }> }) {
  return handle(async () => {
    const admin = await requireUser("admin");
    const { id } = await ctx.params;
    const p = await parseBody(req, AdminUserPatchBody);
    if (!p.ok) return p.res;
    if (id === admin.id) throw new HttpError(400, "You cannot change your own account here.");
    const target = (await sql<{ id: string; role: string; disabled: boolean }[]>`SELECT id, role, disabled FROM users WHERE id = ${id} AND email IS NOT NULL`)[0];
    if (!target) throw new HttpError(404, "User not found.");
    if (p.data.role && p.data.role !== target.role) {
      await sql`UPDATE users SET role = ${p.data.role} WHERE id = ${id}`;
      await audit(admin.id, "role_changed", id, { from: target.role, to: p.data.role });
    }
    if (p.data.disabled !== undefined && p.data.disabled !== target.disabled) {
      await sql`UPDATE users SET disabled = ${p.data.disabled} WHERE id = ${id}`;
      if (p.data.disabled) await sql`DELETE FROM sessions WHERE user_id = ${id}`;
      await audit(admin.id, p.data.disabled ? "account_disabled" : "account_enabled", id);
    }
    return NextResponse.json({ ok: true });
  });
}
