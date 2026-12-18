import { randomUUID } from "node:crypto";
import mammoth from "mammoth";
import { extractText } from "unpdf";
import type postgres from "postgres";
import { sql } from "./db";
import type { StoredOriginal } from "./storage";

const MAX_CHAPTERS = 80;
const MAX_PAGES = 2000;
const DEFAULT_PAGE_CHARS = 1400;

/** Pulls plain text out of an uploaded .txt/.md, .pdf or .docx file. */
export async function extractFileText(filename: string, buffer: Buffer): Promise<string> {
  const name = filename.toLowerCase();
  if (name.endsWith(".pdf")) {
    const { text } = await extractText(new Uint8Array(buffer), { mergePages: true });
    return Array.isArray(text) ? text.join("\n\n") : text;
  }
  if (name.endsWith(".docx")) {
    const result = await mammoth.extractRawText({ buffer });
    return result.value;
  }
  return buffer.toString("utf8");
}

/** Normalise line endings, drop page-break characters, and cap runs of blank lines. */
function normalize(text: string): string {
  return text
    .replace(/\r\n?/g, "\n")
    .replace(/\u000c/g, "\n")
    .replace(/[ \t]+\n/g, "\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();
}

const HEADING = /^\s*(?:(chapter|unit|part|lesson|section)\s+([0-9]+|[ivxlcdm]+|[a-z]+)\b.*|#{1,2}\s+\S.*)\s*$/i;

function cleanHeading(line: string): string {
  return line
    .replace(/^#{1,6}\s+/, "")
    .replace(/\s+/g, " ")
    .trim()
    .slice(0, 120);
}

export type ChapterText = { title: string; body: string };

/** Splits a book into chapters by "Chapter N", "Unit II", markdown headings, etc. Falls back to one chapter. */
export function splitChapters(raw: string, fallbackTitle: string): ChapterText[] {
  const text = normalize(raw);
  if (!text) return [];

  const lines = text.split("\n");
  const starts: { index: number; title: string }[] = [];
  for (let i = 0; i < lines.length; i++) {
    if (HEADING.test(lines[i])) starts.push({ index: i, title: cleanHeading(lines[i]) || `Chapter ${starts.length + 1}` });
  }

  const chapters: ChapterText[] = [];
  if (starts.length === 0) {
    chapters.push({ title: fallbackTitle, body: text });
  } else {
    if (starts[0].index > 0) {
      const preamble = lines.slice(0, starts[0].index).join("\n").trim();
      if (preamble.length > 0) chapters.push({ title: "Introduction", body: preamble });
    }
    for (let i = 0; i < starts.length; i++) {
      const from = starts[i].index + 1; // drop the heading line itself
      const to = i + 1 < starts.length ? starts[i + 1].index : lines.length;
      const body = lines.slice(from, to).join("\n").trim();
      if (body) chapters.push({ title: starts[i].title, body });
    }
  }
  return chapters.slice(0, MAX_CHAPTERS);
}

/** Splits chapter text into page-sized chunks on paragraph boundaries. */
export function paginate(body: string, maxChars = DEFAULT_PAGE_CHARS): string[] {
  const text = normalize(body);
  if (!text) return [];
  const paras = text.split(/\n{2,}/).map((p) => p.trim()).filter(Boolean);
  const pages: string[] = [];
  let current = "";
  const flush = () => {
    if (current.trim()) pages.push(current.trim());
    current = "";
  };
  for (const para of paras) {
    if (para.length > maxChars) {
      flush();
      for (let i = 0; i < para.length; i += maxChars) pages.push(para.slice(i, i + maxChars).trim());
      continue;
    }
    if (current && current.length + para.length + 2 > maxChars) flush();
    current = current ? `${current}\n\n${para}` : para;
  }
  flush();
  return pages.length ? pages : [text];
}

async function uniqueChapterTitle(tx: postgres.TransactionSql, bookId: string, base: string): Promise<string> {
  let title = base.slice(0, 120) || "Chapter";
  for (let n = 2; n < 500; n++) {
    const rows = await tx`SELECT id FROM chapters WHERE book_id = ${bookId} AND title = ${title} LIMIT 1`;
    if (!rows.length) return title;
    title = `${base.slice(0, 110)} (${n})`;
  }
  return `${base.slice(0, 100)} (${Date.now()})`;
}

/** Records an uploaded original file so it can be opened/downloaded later. */
async function recordOriginal(
  tx: postgres.TransactionSql,
  bookId: string,
  ownerId: string,
  original: StoredOriginal | undefined,
): Promise<string | null> {
  if (!original) return null;
  const rows = await tx<{ id: string }[]>`
    INSERT INTO book_files (book_id, owner_id, filename, mime_type, size_bytes, storage_key)
    VALUES (${bookId}, ${ownerId}, ${original.filename.slice(0, 255)}, ${original.mimeType.slice(0, 120)},
            ${original.sizeBytes}, ${original.storageKey})
    RETURNING id`;
  return rows[0]?.id ?? null;
}

export type IngestBookArgs = {
  ownerId: string;
  bookId?: string;
  title: string;
  subject: string;
  firstChapterNumber: number;
  firstChapterOrder: number;
  author?: string;
  filename?: string;
  text: string;
  status?: "draft" | "published";
  totalChapters?: number;
  original?: StoredOriginal;
};

export type ChapterIndexEntry = { order: number; number: number | null; title: string; pages: number };
export type IngestBookResult = { bookId: string; chapterCount: number; pageCount: number; bookFileId: string | null; expectedChapters: number | null; chapterIndex: ChapterIndexEntry[] };

/**
 * Stores an uploaded book. Chapters reuse `chapters` (book_id set) and pages reuse
 * `passages`, so the existing study pipeline works on each page with no extra work.
 * Knowledge nodes, hints and enrichment are built lazily when a page is first studied.
 */
export async function ingestBook(args: IngestBookArgs): Promise<IngestBookResult> {
  const chapters = splitChapters(args.text, args.title);
  if (!chapters.length) throw new Error("No readable text was found in the file.");

  return sql.begin(async (tx) => {
    const bookId = args.bookId ?? randomUUID();
    await tx`
      INSERT INTO books (id, owner_id, title, subject, author, status, source_filename, total_chapters)
      VALUES (${bookId}, ${args.ownerId}, ${args.title.slice(0, 200)}, ${args.subject.slice(0, 120)},
              ${(args.author ?? "").slice(0, 160)}, ${args.status ?? "published"}, ${(args.filename ?? "").slice(0, 240)}, ${args.totalChapters ?? null})`;
    const bookFileId = await recordOriginal(tx, bookId, args.ownerId, args.original);

    let pageCount = 0;
    let chapterCount = 0;
    const chapterIndex: ChapterIndexEntry[] = [];
    for (let ci = 0; ci < chapters.length && pageCount < MAX_PAGES; ci++) {
      const chapter = chapters[ci];
      const title = await uniqueChapterTitle(tx, bookId, chapter.title);
      const chapterNumber = args.firstChapterNumber + ci;
      const chapterOrder = args.firstChapterOrder + ci;
      const ch = await tx<{ id: string }[]>`
        INSERT INTO chapters (owner_id, title, syllabus_scope, chapter_number, chapter_order, book_id, book_file_id)
        VALUES (${args.ownerId}, ${title}, ${args.subject.slice(0, 120)}, ${chapterNumber}, ${chapterOrder}, ${bookId}, ${bookFileId})
        RETURNING id`;
      chapterCount++;

      const pages = paginate(chapter.body);
      let savedPages = 0;
      for (let pi = 0; pi < pages.length && pageCount < MAX_PAGES; pi++) {
        await tx`
          INSERT INTO passages (owner_id, chapter_id, title, section_order, syllabus_scope, raw_text)
          VALUES (${args.ownerId}, ${ch[0].id}, ${`Page ${pi + 1}`}, ${pi}, ${args.subject.slice(0, 120)}, ${pages[pi]})`;
        pageCount++;
        savedPages++;
      }
      chapterIndex.push({ order: chapterOrder, number: chapterNumber, title, pages: savedPages });
    }
    return { bookId, chapterCount, pageCount, bookFileId, expectedChapters: args.totalChapters ?? null, chapterIndex };
  });
}

export type IngestChapterArgs = {
  ownerId: string;
  bookId?: string | null;
  newBookId?: string;
  book?: { title: string; subject: string; author?: string; status?: "draft" | "published" };
  chapterTitle?: string;
  chapterNumber?: number;
  chapterOrder?: number;
  filename?: string;
  text: string;
  original?: StoredOriginal;
};

export type IngestChapterResult = {
  bookId: string;
  chapterId: string;
  chapterTitle: string;
  chapterNumber: number | null;
  chapterOrder: number;
  pageCount: number;
  chapterCount: number;
  bookFileId: string | null;
};

/**
 * Adds a single chapter to an existing book (or starts a new book with it). The whole
 * file becomes one chapter; if its first line is a "Chapter N"/heading it is used as the
 * chapter title (unless one is supplied) and dropped from the body.
 */
export async function ingestChapter(args: IngestChapterArgs): Promise<IngestChapterResult> {
  const text = normalize(args.text);
  if (!text) throw new Error("No readable text was found in the file.");

  const lines = text.split("\n");
  let body = text;
  let detected: string | undefined;
  const first = lines.findIndex((l) => l.trim().length > 0);
  if (first >= 0 && HEADING.test(lines[first])) {
    detected = cleanHeading(lines[first]) || undefined;
    const rest = lines.slice(first + 1).join("\n").trim();
    if (rest) body = rest;
  }

  const pages = paginate(body);
  if (!pages.length) throw new Error("No readable text was found in the file.");

  return sql.begin(async (tx) => {
    let bookId = args.bookId ?? null;
    let subject: string;

    if (bookId) {
      const found = await tx<{ subject: string }[]>`SELECT subject FROM books WHERE id = ${bookId}`;
      if (!found[0]) throw new Error("That book was not found.");
      subject = found[0].subject;
    } else {
      if (!args.book) throw new Error("Book details are required to start a new book.");
      bookId = args.newBookId ?? randomUUID();
      await tx`
        INSERT INTO books (id, owner_id, title, subject, author, status, source_filename)
        VALUES (${bookId}, ${args.ownerId}, ${args.book.title.slice(0, 200)}, ${args.book.subject.slice(0, 120)},
                ${(args.book.author ?? "").slice(0, 160)}, ${args.book.status ?? "published"}, ${(args.filename ?? "").slice(0, 240)})`;
      subject = args.book.subject.slice(0, 120);
    }

    const bookFileId = await recordOriginal(tx, bookId, args.ownerId, args.original);

    const order =
      args.chapterOrder && args.chapterOrder > 0
        ? Math.round(args.chapterOrder)
        : ((await tx<{ n: number }[]>`SELECT COALESCE(MAX(chapter_order), 0)::int AS n FROM chapters WHERE book_id = ${bookId}`)[0]?.n ?? 0) + 1;

    const base = (args.chapterTitle || detected || `Chapter ${order}`).slice(0, 120) || `Chapter ${order}`;
    const title = await uniqueChapterTitle(tx, bookId, base);

    const chapterNumber = args.chapterNumber ?? order;

    const ch = await tx<{ id: string }[]>`
      INSERT INTO chapters (owner_id, title, syllabus_scope, chapter_number, chapter_order, book_id, book_file_id)
      VALUES (${args.ownerId}, ${title}, ${subject}, ${chapterNumber}, ${order}, ${bookId}, ${bookFileId})
      RETURNING id`;
    const chapterId = ch[0].id;

    let pageCount = 0;
    for (let pi = 0; pi < pages.length && pageCount < MAX_PAGES; pi++) {
      await tx`
        INSERT INTO passages (owner_id, chapter_id, title, section_order, syllabus_scope, raw_text)
        VALUES (${args.ownerId}, ${chapterId}, ${`Page ${pi + 1}`}, ${pi}, ${subject}, ${pages[pi]})`;
      pageCount++;
    }

    const [cnt] = await tx<{ n: number }[]>`SELECT count(*)::int AS n FROM chapters WHERE book_id = ${bookId}`;
    return { bookId: bookId as string, chapterId, chapterTitle: title, chapterNumber, chapterOrder: order, pageCount, chapterCount: cnt.n, bookFileId };
  });
}
