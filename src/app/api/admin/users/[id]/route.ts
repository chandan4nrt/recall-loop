import { NextResponse } from "next/server";
import { z } from "zod";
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
    if (!z.string().uuid().safeParse(id).success) throw new HttpError(400, "Invalid user id.");
    const p = await parseBody(req, AdminUserPatchBody);
    if (!p.ok) return p.res;
    if (id === admin.id) throw new HttpError(400, "You cannot change your own account here.");
    if (p.data.classId !== undefined && (p.data.role !== undefined || p.data.disabled !== undefined)) {
      throw new HttpError(400, "Change class membership separately from role or account status.");
    }
    const target = (await sql<{ id: string; role: string; disabled: boolean }[]>`SELECT id, role, disabled FROM users WHERE id = ${id} AND email IS NOT NULL`)[0];
    if (!target) throw new HttpError(404, "User not found.");
    if (p.data.classId !== undefined) {
      if ((p.data.role ?? target.role) !== "student") throw new HttpError(400, "Only students can be moved between classes.");

      let destination: { id: string; section_id: string | null } | undefined;
      if (p.data.classId) {
        destination = (await sql<{ id: string; section_id: string | null }[]>`
          SELECT c.id,
                 (SELECT s.id FROM class_sections s WHERE s.class_id = c.id ORDER BY s.created_at, s.id LIMIT 1) AS section_id
          FROM classes c WHERE c.id = ${p.data.classId}`)[0];
        if (!destination?.section_id) throw new HttpError(400, "Choose a valid class with at least one section.");
      }

      const previousClassIds = await sql<{ class_id: string }[]>`SELECT class_id FROM class_members WHERE student_id = ${id}`;
      const previous = previousClassIds.map((row) => row.class_id).sort();
      const next = p.data.classId ? [p.data.classId] : [];
      await sql.begin(async (tx) => {
        await tx`DELETE FROM class_members WHERE student_id = ${id} AND (${p.data.classId ?? null}::uuid IS NULL OR class_id <> ${p.data.classId ?? null})`;
        if (destination?.section_id) {
          await tx`
            INSERT INTO class_members (class_id, student_id, section_id)
            VALUES (${destination.id}, ${id}, ${destination.section_id})
            ON CONFLICT (class_id, student_id) DO NOTHING`;
        }
      });

      if (previous.join(",") !== next.join(",")) {
        await audit(admin.id, "student_class_changed", id, { fromClassIds: previous, toClassIds: next });
      }
      return NextResponse.json({ ok: true });
    }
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
