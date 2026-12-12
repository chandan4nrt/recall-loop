import { randomUUID } from "node:crypto";
import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import { env } from "./env";

/** Location of an uploaded original file, relative to the uploads directory. */
export type StoredOriginal = { storageKey: string; filename: string; mimeType: string; sizeBytes: number };

function safeName(name: string): string {
  const base = path.basename(name).replace(/[^\w.\- ]+/g, "_").trim();
  return (base || "file").slice(-120);
}

function bookDir(bookId: string): string {
  return path.join(env.uploadsDir, "books", bookId);
}

function inside(filePath: string): string {
  const root = env.uploadsDir + path.sep;
  const resolved = path.resolve(filePath);
  if (!resolved.startsWith(root)) throw new Error("Invalid storage path.");
  return resolved;
}

/** Writes the uploaded bytes to disk unchanged and returns where they live. */
export async function writeBookFile(bookId: string, filename: string, bytes: Buffer): Promise<StoredOriginal> {
  const name = `${randomUUID()}-${safeName(filename)}`;
  const dir = bookDir(bookId);
  await mkdir(dir, { recursive: true });
  const filePath = path.join(dir, name);
  await writeFile(filePath, bytes);
  return {
    storageKey: `books/${bookId}/${name}`,
    filename: filename.slice(0, 255),
    sizeBytes: bytes.length,
    mimeType: "",
  };
}

/** Reads an original file back exactly as it was uploaded. */
export async function readBookFile(storageKey: string): Promise<Buffer> {
  return readFile(inside(path.join(env.uploadsDir, storageKey)));
}

/** Removes a single stored file (e.g. a failed upload). */
export async function deleteStoredFile(storageKey: string): Promise<void> {
  await rm(inside(path.join(env.uploadsDir, storageKey)), { force: true });
}

/** Removes every original file for a book (used when the book is deleted). */
export async function deleteBookFiles(bookId: string): Promise<void> {
  await rm(bookDir(bookId), { recursive: true, force: true });
}
