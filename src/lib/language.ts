/**
 * Students only see the passage. Models sometimes leak internal bookkeeping words
 * ("source nodes", ids like L1/X2, "checkpoints") into questions and feedback.
 * `studentSafe` rewrites those; `mentionsInternals` lets us ask the model to retry first.
 */

const NODE_PHRASE = "(?:source|given|provided|knowledge)\\s+nodes?";

export function mentionsInternals(text: string): boolean {
  return (
    new RegExp(`\\b${NODE_PHRASE}\\b`, "i").test(text) ||
    /\bnodes?\s+[LX]\d{1,2}\b/i.test(text) ||
    /[\(\[]\s*(?:ref\s*)?[LX]\d{1,2}(?:\s*[,;]\s*[LX]\d{1,2})*\s*[\)\]]/i.test(text) ||
    /\bref(?:erence)?s?\s*[:#]?\s*[LX]\d{1,2}\b/i.test(text) ||
    /\bcheckpoints?\b/i.test(text)
  );
}

export function studentSafe(text: string): string {
  return text
    .replace(new RegExp(`\\b(according to|based on|from|using|in|per|within)\\s+(?:the\\s+)?${NODE_PHRASE}\\b`, "gi"), "$1 the passage")
    .replace(new RegExp(`\\b(?:the\\s+)?${NODE_PHRASE}\\b`, "gi"), "the passage")
    .replace(/\bnodes?\s+[LX]\d{1,2}\b/gi, "the passage")
    .replace(/\s*[\(\[]\s*(?:ref\s*)?[LX]\d{1,2}(?:\s*[,;]\s*[LX]\d{1,2})*\s*[\)\]]/gi, "")
    .replace(/\bref(?:erence)?s?\s*[:#]?\s*[LX]\d{1,2}\b/gi, "")
    .replace(/\bcheckpoints\b/gi, "key points")
    .replace(/\bcheckpoint\b/gi, "key point")
    .replace(/\b(the passage)(\s+the passage)+/gi, "$1")
    .replace(/\s{2,}/g, " ")
    .replace(/\s+([,.;:?!])/g, "$1")
    .trim();
}

/** Prompt rule block reused by every prompt that produces text a student will read. */
export const STUDENT_FACING_RULES =
  "The student has only read the passage. They cannot see any ids, 'nodes', 'sources', 'refs' or 'checkpoints'. " +
  "In every field the student will read: write plain language; make each question understandable on its own (state any situation inside it); " +
  "refer to the material only as 'the passage' or 'the text', or name the idea itself; " +
  "NEVER write 'source nodes', 'nodes', 'refs', 'checkpoints' or ids such as L1 or X2; " +
  "for an idea from another chapter write 'In your <chapter title> chapter, ...'.";

/** Maps a model-provided key (maybe a title or different casing) to a real key, or null. */
export function matchKey(raw: string, items: { key: string; title: string }[]): string | null {
  const norm = (s: string) => s.toLowerCase().replace(/[^a-z0-9]+/g, " ").trim();
  const r = norm(raw);
  if (!r) return null;
  const exact = items.find((i) => i.key === raw);
  if (exact) return exact.key;
  const byKey = items.find((i) => norm(i.key) === r);
  if (byKey) return byKey.key;
  const byTitle = items.find((i) => norm(i.title) === r);
  return byTitle ? byTitle.key : null;
}
