import { NextResponse } from "next/server";
import { loadParagraph, teacherForPassage } from "@/lib/access";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { HttpError } from "@/lib/errors";
import { ConfusionBody } from "@/lib/schemas";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** "Add to confusion": flag a paragraph, optionally with a note, optionally sharing it with the teacher. */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser();
    const p = await parseBody(req, ConfusionBody);
    if (!p.ok) return p.res;
    const para = await loadParagraph(user.id, p.data.paragraphId);
    if (p.data.share && !(await teacherForPassage(user.id, para.passageId))) {
      throw new HttpError(400, "This passage did not come from a class, so there is no teacher to share it with.");
    }
    const r = await sql<{ id: string }[]>`
      INSERT INTO confusions (user_id, paragraph_id, note, shared_with_teacher)
      VALUES (${user.id}, ${para.id}, ${p.data.note}, ${p.data.share})
      ON CONFLICT (user_id, paragraph_id) DO UPDATE SET note = EXCLUDED.note, status = 'open', resolved_at = NULL,
        shared_with_teacher = confusions.shared_with_teacher OR EXCLUDED.shared_with_teacher
      RETURNING id`;
    return NextResponse.json({ id: r[0].id }, { status: 201 });
  });
}
