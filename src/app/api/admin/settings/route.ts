import { NextResponse } from "next/server";
import { handle, parseBody } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { AdminSettingsBody } from "@/lib/schemas";
import { audit, getSettings, saveSettings } from "@/lib/settings";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return handle(async () => {
    await requireUser("admin");
    return NextResponse.json(await getSettings());
  });
}

export async function PATCH(req: Request) {
  return handle(async () => {
    const admin = await requireUser("admin");
    const p = await parseBody(req, AdminSettingsBody);
    if (!p.ok) return p.res;
    const next = await saveSettings(p.data as never, admin.id);
    await audit(admin.id, "settings_changed", "platform", p.data);
    return NextResponse.json(next);
  });
}
