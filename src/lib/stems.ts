/** Progressive question stem chips. They fade as the student's Bloom depth rises. */
const STARTER = [
  "What is ___?",
  "Why does ___ happen?",
  "What are the parts of ___?",
  "What is an example of ___?",
  "How is ___ defined?",
  "What does ___ do?",
];
const MID = [
  "What would break if ___?",
  "Why does ___ happen before ___?",
  "How is ___ different from ___?",
  "What happens to ___ when ___ changes?",
];
const ADVANCED = [
  "What would change if ___ were reversed?",
  "Design a case where ___ fails, and explain why.",
];
const EXPERT = ["Which assumption behind ___ is weakest, and why?"];

export function chipCount(depth: number): number {
  if (depth < 2.5) return 6;
  if (depth < 4) return 4;
  if (depth < 5) return 2;
  if (depth < 5.5) return 1;
  return 0;
}

export function stemChipsFor(depth: number): string[] {
  const pool = depth < 2.5 ? STARTER : depth < 4 ? MID : depth < 5 ? ADVANCED : EXPERT;
  return pool.slice(0, chipCount(depth));
}
