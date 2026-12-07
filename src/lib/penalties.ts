import { sql } from "./db";
import { validatePenaltyConfig, type PenaltyConfig } from "./hints";
import { getSettings } from "./settings";

/**
 * Hint penalties come from the class that assigned the passage to this student (most recent assignment wins).
 * Passages students add themselves use the defaults.
 */
export async function getPenaltyConfig(userId: string, passageId: string): Promise<PenaltyConfig> {
  const rows = await sql<{ hint_penalties: unknown }[]>`
    SELECT c.hint_penalties
    FROM passage_classes pc
    JOIN classes c ON c.id = pc.class_id
    JOIN class_members cm ON cm.class_id = c.id AND cm.student_id = ${userId}
    WHERE pc.passage_id = ${passageId}
    ORDER BY pc.assigned_at DESC LIMIT 1`;
  const fallback = (await getSettings()).defaultHintPenalties;
  if (!rows[0]) return fallback;
  const v = validatePenaltyConfig(rows[0].hint_penalties);
  return v.ok ? v.value : fallback;
}
