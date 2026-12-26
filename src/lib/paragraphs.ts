export const normTag = (s: string) =>
  s
    .normalize("NFKC")
    .toLowerCase()
    .replace(/[^\p{L}\p{N}\s-]+/gu, " ")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 40);

export function htmlToPlainText(input: string): string {
  const looksHtml = /<\/?[a-z][\s\S]*>/i.test(input);
  if (!looksHtml) return input.replace(/\r\n?/g, "\n").trim();
  return input
    .replace(/\r\n?/g, "\n")
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6]|tr|blockquote|section|article)>/gi, "\n\n")
    .replace(/<li[^>]*>/gi, "- ")
    .replace(/<[^>]+>/g, " ")
    .replace(/&nbsp;/gi, " ")
    .replace(/&amp;/gi, "&")
    .replace(/&lt;/gi, "<")
    .replace(/&gt;/gi, ">")
    .replace(/&quot;/gi, '"')
    .replace(/&#39;/gi, "'")
    .replace(/&#(\d+);/g, (_, n) => {
      const code = Number(n);
      return Number.isFinite(code) ? String.fromCodePoint(code) : "";
    })
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .replace(/[ \t]{2,}/g, " ")
    .trim();
}

/** Splits a passage into paragraphs: blank lines first, then ~3-sentence chunks for long blocks. */
export function splitParagraphs(text: string): string[] {
  const plain = htmlToPlainText(text);
  const blocks = plain.split(/\r?\n\s*\r?\n/).map((b) => b.replace(/\s+/g, " ").trim()).filter(Boolean);
  const out: string[] = [];
  for (const b of blocks) {
    if (b.length <= 700) {
      out.push(b);
      continue;
    }
    const sentences = b.match(/[^.!?।؟]+[.!?।؟]+["')\]]*\s*|[^.!?।؟]+$/g) ?? [b];
    let cur = "";
    for (const s of sentences) {
      if ((cur + s).length > 380 && cur) {
        out.push(cur.trim());
        cur = s;
      } else cur += s;
    }
    if (cur.trim()) out.push(cur.trim());
  }
  return out.slice(0, 80);
}

export const normTerm = (w: string) =>
  w
    .normalize("NFD")
    .replace(/\p{M}+/gu, "")
    .toLowerCase()
    .replace(/^[^\p{L}\p{N}]+|[^\p{L}\p{N}]+$/gu, "")
    .slice(0, 60);
