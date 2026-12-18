import { randomUUID } from "node:crypto";
import { NextResponse } from "next/server";
import { z } from "zod";
import { handle } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { extractFileText, ingestBook, ingestChapter, splitChapters } from "@/lib/books";
import { sql } from "@/lib/db";
import { audit } from "@/lib/settings";
import { deleteBookFiles, deleteStoredFile, writeBookFile } from "@/lib/storage";
import { HttpError } from "@/lib/errors";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export const maxDuration = 300;

const MAX_FILE_BYTES = 30 * 1024 * 1024;
const ALLOWED = /\.(txt|md|markdown|pdf|docx)$/i;

function mimeFor(name: string, provided?: string | null): string {
  if (provided) return provided;
  const n = name.toLowerCase();
  if (n.endsWith(".pdf")) return "application/pdf";
  if (n.endsWith(".docx")) return "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (n.endsWith(".md") || n.endsWith(".markdown")) return "text/markdown";
  return "text/plain; charset=utf-8";
}

function assertSameSite(req: Request) {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (!origin || !host) return;
  try {
    if (new URL(origin).host !== host) throw new HttpError(403, "Cross-site request blocked.");
  } catch (e) {
    if (e instanceof HttpError) throw e;
    throw new HttpError(403, "Cross-site request blocked.");
  }
}

/**
 * Admin uploads a whole book or one chapter (.txt/.md/.pdf/.docx).
 * Whole book: split into chapters automatically. Single chapter: appended to an
 * existing book, or used to start a new book. Everything is stored page by page.
 */
export async function POST(req: Request) {
  return handle(async () => {
    const user = await requireUser("admin");
    assertSameSite(req);

    let form: FormData;
    try {
      form = await req.formData();
    } catch {
      throw new HttpError(400, "Send the book as a file upload form.");
    }

    const mode = String(form.get("mode") ?? "book").trim() === "chapter" ? "chapter" : "book";
    const title = String(form.get("title") ?? "").trim();
    const subject = String(form.get("subject") ?? "").trim();
    const author = String(form.get("author") ?? "").trim();
    const status = String(form.get("status") ?? "published") === "draft" ? "draft" : "published";
    const bookIdRaw = String(form.get("bookId") ?? "").trim();
    const chapterTitle = String(form.get("chapterTitle") ?? "").trim().slice(0, 120);
    const chapterOrderRaw = String(form.get("chapterOrder") ?? "").trim();
    const chapterNumberRaw = String(form.get("chapterNumber") ?? "").trim();
    const totalChaptersRaw = String(form.get("totalChapters") ?? "").trim();

    let bookId: string | null = null;
    if (mode === "chapter" && bookIdRaw) {
      const parsedId = z.string().uuid().safeParse(bookIdRaw);
      if (!parsedId.success) throw new HttpError(400, "That book was not found.");
      const found = await sql<{ id: string }[]>`SELECT id FROM books WHERE id = ${parsedId.data}`;
      if (!found[0]) throw new HttpError(404, "That book was not found.");
      bookId = parsedId.data;
    }

    if (!bookId) {
      if (!title) throw new HttpError(400, "title: Give the book a title.");
      if (!subject) throw new HttpError(400, "subject: Give the book a subject.");
    }

    if (!chapterOrderRaw) throw new HttpError(400, "chapterOrder: Chapter index is required.");
    if (!chapterNumberRaw) throw new HttpError(400, "chapterNumber: Chapter number is required.");
    const chapterOrderValue = Number(chapterOrderRaw);
    if (!Number.isInteger(chapterOrderValue) || chapterOrderValue < 1 || chapterOrderValue > 80) {
      throw new HttpError(400, "chapterOrder: Use a whole number between 1 and 80.");
    }
    const chapterOrder = chapterOrderValue;
    const chapterNumberValue = Number(chapterNumberRaw);
    if (!Number.isInteger(chapterNumberValue) || chapterNumberValue < 1 || chapterNumberValue > 80) {
      throw new HttpError(400, "chapterNumber: Use a whole number between 1 and 80.");
    }
    const chapterNumber = chapterNumberValue;

    let totalChapters: number | undefined;
    if (mode === "book" && totalChaptersRaw) {
      const n = Number(totalChaptersRaw);
      if (!Number.isInteger(n) || n < 1 || n > 80) throw new HttpError(400, "totalChapters: Use a whole number between 1 and 80.");
      totalChapters = n;
    }

    const file = form.get("file");
    if (!(file instanceof File) || file.size === 0) throw new HttpError(400, "Choose a file to upload.");
    if (file.size > MAX_FILE_BYTES) throw new HttpError(413, "That file is larger than 30 MB.");
    if (!ALLOWED.test(file.name)) throw new HttpError(415, "Upload a .txt, .md, .pdf or .docx file.");

    const buffer = Buffer.from(await file.arrayBuffer());
    const text = await extractFileText(file.name, buffer);
    if (text.trim().length < 40) throw new HttpError(422, "No readable text was found. Scanned PDFs need OCR before uploading.");
    if (mode === "book") {
      const chapterCount = splitChapters(text, title).length;
      if (chapterNumber + chapterCount - 1 > 80) {
        throw new HttpError(400, "The chapter number range for this book exceeds 80.");
      }
      if (chapterOrder + chapterCount - 1 > 80) {
        throw new HttpError(400, "The chapter index range for this book exceeds 80.");
      }
    }

    const appending = mode === "chapter" && Boolean(bookId);
    const newBookId = bookId ?? randomUUID();
    const stored = { ...(await writeBookFile(newBookId, file.name, buffer)), mimeType: mimeFor(file.name, file.type) };

    try {
      if (mode === "chapter") {
        const result = await ingestChapter({
          ownerId: user.id,
          bookId: appending ? bookId : null,
          newBookId,
          book: appending ? undefined : { title, subject, author, status },
          chapterTitle: chapterTitle || undefined,
          chapterNumber,
          chapterOrder,
          filename: file.name,
          text,
          original: stored,
        });
        await audit(user.id, "chapter_added", result.bookId, { title, subject, ...result });
        return NextResponse.json({ mode, ...result }, { status: 201 });
      }

      const result = await ingestBook({
        ownerId: user.id,
        bookId: newBookId,
        title,
        subject,
        firstChapterNumber: chapterNumber,
        firstChapterOrder: chapterOrder,
        author,
        filename: file.name,
        text,
        status,
        totalChapters,
        original: stored,
      });
      await audit(user.id, "book_uploaded", result.bookId, { title, subject, ...result });
      return NextResponse.json({ mode, ...result }, { status: 201 });
    } catch (e) {
      if (appending) await deleteStoredFile(stored.storageKey).catch(() => {});
      else await deleteBookFiles(newBookId).catch(() => {});
      throw e;
    }
  });
}
