import { json, sql } from "./db";
import { DEFAULT_PENALTIES, validatePenaltyConfig, type PenaltyConfig } from "./hints";

export type PlatformSettings = { allowCameraCheck: boolean; defaultQuizDays: number; defaultHintPenalties: PenaltyConfig };

export const DEFAULT_SETTINGS: PlatformSettings = { allowCameraCheck: false, defaultQuizDays: 3, defaultHintPenalties: DEFAULT_PENALTIES };

let cache: { at: number; v: PlatformSettings } | null = null;

export async function getSettings(): Promise<PlatformSettings> {
  if (cache && Date.now() - cache.at < 15_000) return cache.v;
  const r = await sql<{ value: Partial<PlatformSettings> }[]>`SELECT value FROM app_settings WHERE key = 'platform'`;
  const raw = r[0]?.value ?? {};
  const pen = validatePenaltyConfig(raw.defaultHintPenalties);
  const v: PlatformSettings = {
    allowCameraCheck: typeof raw.allowCameraCheck === "boolean" ? raw.allowCameraCheck : DEFAULT_SETTINGS.allowCameraCheck,
    defaultQuizDays: typeof raw.defaultQuizDays === "number" ? raw.defaultQuizDays : DEFAULT_SETTINGS.defaultQuizDays,
    defaultHintPenalties: pen.ok ? pen.value : DEFAULT_PENALTIES,
  };
  cache = { at: Date.now(), v };
  return v;
}

export async function saveSettings(patch: Partial<PlatformSettings>, actorId: string): Promise<PlatformSettings> {
  const next = { ...(await getSettings()), ...patch };
  await sql`
    INSERT INTO app_settings (key, value, updated_by) VALUES ('platform', ${json(next)}, ${actorId})
    ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, updated_by = EXCLUDED.updated_by, updated_at = now()`;
  cache = null;
  return next;
}

export async function audit(actorId: string, action: string, target: string, detail: unknown = {}) {
  await sql`INSERT INTO audit_log (actor_id, action, target, detail) VALUES (${actorId}, ${action}, ${target}, ${json(detail)})`;
}
