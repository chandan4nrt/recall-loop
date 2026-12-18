"use client";
import { useCallback, useEffect, useState } from "react";
import { api, post, type BookSummary, type ClassLite } from "@/lib/client";
import { Btn, Busy, Card, Empty, ErrorNote, inputCls, Pill } from "./ui";

type ListResponse = { books: BookSummary[]; classes: ClassLite[] };

export default function BookManager() {
  const [books, setBooks] = useState<BookSummary[] | null>(null);
  const [classes, setClasses] = useState<ClassLite[]>([]);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const r = await api<ListResponse>("/api/books");
      setBooks(r.books);
      setClasses(r.classes);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);

  return (
    <>
      <UploadCard books={books} classes={classes} onUploaded={load} onNotice={setNotice} />
      <Card title="Library">
        <ErrorNote message={error} />
        {notice && <p className="mb-2 text-sm text-accent-deep">{notice}</p>}
        {!books ? (
          <Busy label="Loading books…" />
        ) : books.length === 0 ? (
          <Empty>No books yet. Upload a book above to serve it chapter by chapter, page by page.</Empty>
        ) : (
          <ul className="divide-y divide-line">
            {books.map((b) => (
              <BookRow key={b.id} book={b} classes={classes} onChanged={load} onNotice={setNotice} />
            ))}
          </ul>
        )}
      </Card>
    </>
  );
}

function UploadCard({ books, classes, onUploaded, onNotice }: { books: BookSummary[] | null; classes: ClassLite[]; onUploaded: () => void; onNotice: (s: string | null) => void }) {
  const [mode, setMode] = useState<"book" | "chapter">("book");
  const [target, setTarget] = useState("new");
  const [title, setTitle] = useState("");
  const [subject, setSubject] = useState("");
  const [author, setAuthor] = useState("");
  const [status, setStatus] = useState<"draft" | "published">("published");
  const [totalChapters, setTotalChapters] = useState("");
  const [chapterTitle, setChapterTitle] = useState("");
  const [chapterOrder, setChapterOrder] = useState("");
  const [selectedClassIds, setSelectedClassIds] = useState<string[]>([]);
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const list = books ?? [];
  const creatingBook = mode === "book" || target === "new";
  const ready =
    Boolean(file) &&
    (creatingBook ? title.trim().length >= 1 && subject.trim().length >= 1 : true);

  function reset() {
    setFile(null);
    setChapterTitle("");
    setChapterOrder("");
    setTotalChapters("");
    setSelectedClassIds([]);
    if (creatingBook) {
      setTitle("");
      setSubject("");
      setAuthor("");
    }
  }

  async function submit() {
    if (!file) return;
    setBusy(true);
    setError(null);
    onNotice(null);
    try {
      const form = new FormData();
      form.set("mode", mode);
      if (creatingBook) {
        form.set("title", title.trim());
        form.set("subject", subject.trim());
        form.set("author", author.trim());
        form.set("status", status);
        if (totalChapters.trim()) form.set("totalChapters", totalChapters.trim());
      }
      if (mode === "chapter") {
        if (!creatingBook) form.set("bookId", target);
        if (chapterTitle.trim()) form.set("chapterTitle", chapterTitle.trim());
        if (chapterOrder.trim()) form.set("chapterOrder", chapterOrder.trim());
      }
      form.set("file", file);

      const res = await fetch("/api/admin/books", { method: "POST", body: form });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        mode?: "book" | "chapter";
        bookId?: string;
        chapterTitle?: string;
        chapterCount?: number;
        pageCount?: number;
      };
      if (!res.ok) throw new Error(data.error || `Upload failed (${res.status})`);

      const failedAssignments: string[] = [];
      const assignedClassIds: string[] = [];
      for (const classId of selectedClassIds) {
        try {
          if (!data.bookId) throw new Error("The upload response did not include a book id.");
          await post(`/api/admin/books/${data.bookId}/assign`, { classId, assigned: true });
          assignedClassIds.push(classId);
        } catch (e) {
          const className = classes.find((item) => item.id === classId)?.name ?? "Selected class";
          failedAssignments.push(`${className}: ${e instanceof Error ? e.message : "Assignment failed."}`);
        }
      }

      if (data.mode === "chapter") {
        const bookName = creatingBook ? title.trim() : list.find((b) => b.id === data.bookId)?.title ?? "the book";
        const assignedTo = assignedClassIds.map((id) => classes.find((item) => item.id === id)?.name).filter(Boolean);
        onNotice(`Added chapter "${data.chapterTitle}" to "${bookName}": ${data.pageCount} page(s).${assignedTo.length ? ` Assigned to ${assignedTo.join(", ")}.` : ""}`);
        if (!creatingBook) setTarget(data.bookId ?? target);
        reset();
      } else {
        const assignedTo = assignedClassIds.map((id) => classes.find((item) => item.id === id)?.name).filter(Boolean);
        onNotice(`Added "${title.trim()}": ${data.chapterCount} chapter(s), ${data.pageCount} page(s).${assignedTo.length ? ` Assigned to ${assignedTo.join(", ")}.` : ""}`);
        reset();
      }
      if (failedAssignments.length) {
        setError(`Upload succeeded, but assignment failed for: ${failedAssignments.join(", ")}. Assign the book from the Library below.`);
      }
      onUploaded();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card title="Upload books & chapters">
      <div className="mb-3 flex flex-wrap gap-2 text-sm">
        {([["book", "Whole book"], ["chapter", "Single chapter"]] as const).map(([m, label]) => (
          <label
            key={m}
            className={`cursor-pointer rounded-md border px-3 py-1.5 ${mode === m ? "border-accent bg-desk font-medium" : "border-line"}`}
          >
            <input type="radio" name="upload-mode" className="sr-only" checked={mode === m} onChange={() => setMode(m)} />
            {label}
          </label>
        ))}
      </div>

      <p className="mb-3 text-sm text-slate-600">
        {mode === "book"
          ? "Upload a whole book (.txt, .md, .pdf or .docx). It is split into chapters and pages automatically."
          : "Upload one chapter at a time. Add it to an existing book or use it to start a new book."}
      </p>

      {mode === "chapter" && (
        <label className="mb-3 block">
          <span className="mb-1 block text-sm font-medium">Add to</span>
          <select className={inputCls} value={target} onChange={(e) => setTarget(e.target.value)}>
            <option value="new">+ New book (create with this chapter)</option>
            {list.map((b) => (
              <option key={b.id} value={b.id}>
                {b.title} — {b.subject}
              </option>
            ))}
          </select>
        </label>
      )}

      {creatingBook && (
        <div className="grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Book title</span>
            <input className={inputCls} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="e.g. Biology Grade 11" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Subject</span>
            <input className={inputCls} value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="e.g. Biology 11" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Author (optional)</span>
            <input className={inputCls} value={author} onChange={(e) => setAuthor(e.target.value)} placeholder="e.g. NCERT" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Visibility</span>
            <select className={inputCls} value={status} onChange={(e) => setStatus(e.target.value as "draft" | "published")}>
              <option value="published">Published (visible once assigned)</option>
              <option value="draft">Draft (admins only)</option>
            </select>
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Total chapters (optional)</span>
            <input className={inputCls} type="number" min={1} max={80} value={totalChapters} onChange={(e) => setTotalChapters(e.target.value)} placeholder="e.g. 12" />
            <span className="mt-1 block text-xs text-slate-500">How many chapters the book has in total. Shown as expected vs. actual.</span>
          </label>
        </div>
      )}

      {mode === "chapter" && (
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Chapter title (optional)</span>
            <input className={inputCls} value={chapterTitle} onChange={(e) => setChapterTitle(e.target.value)} placeholder="Auto-detected from the file" />
          </label>
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Position (optional)</span>
            <input className={inputCls} type="number" min={1} value={chapterOrder} onChange={(e) => setChapterOrder(e.target.value)} placeholder="Append at the end" />
          </label>
        </div>
      )}

      <fieldset className="mt-3 rounded-md border border-line p-3">
        <legend className="px-1 text-sm font-medium">Assign book to classes (optional)</legend>
        <p className="mb-2 text-xs text-slate-500">Assignments apply to the whole book, including this chapter. Existing class assignments are kept.</p>
        {classes.length === 0 ? (
          <p className="text-sm text-slate-600">No classes are available. Create a class first, or assign this book from the Library later.</p>
        ) : (
          <div className="grid gap-2 sm:grid-cols-2">
            {classes.map((classItem) => (
              <label key={classItem.id} className="flex items-center gap-2 text-sm">
                <input
                  type="checkbox"
                  checked={selectedClassIds.includes(classItem.id)}
                  disabled={busy}
                  onChange={(event) => setSelectedClassIds((current) => event.target.checked
                    ? [...current, classItem.id]
                    : current.filter((id) => id !== classItem.id))}
                />
                <span>{classItem.name}{classItem.teacher ? <span className="text-slate-500"> · {classItem.teacher}</span> : null}</span>
              </label>
            ))}
          </div>
        )}
      </fieldset>

      <label className="mt-3 block">
        <span className="mb-1 block text-sm font-medium">{mode === "book" ? "Book file" : "Chapter file"}</span>
        <input type="file" accept=".txt,.md,.markdown,.pdf,.docx" onChange={(e) => setFile(e.target.files?.[0] ?? null)} className="text-sm" />
        <span className="mt-1 block text-xs text-slate-500">Up to 30 MB. Scanned PDFs need OCR first. The original file is kept as-is and can be opened from the reader.</span>
      </label>

      <div className="mt-4 space-y-2">
        <ErrorNote message={error} />
        {busy && (
          <Busy label={mode === "book" ? "Reading the file and splitting it into chapters and pages…" : "Reading the chapter and its pages…"} />
        )}
        <Btn onClick={submit} disabled={!ready || busy}>
          {busy ? "Uploading…" : mode === "book" ? "Upload book" : "Add chapter"}
        </Btn>
      </div>
    </Card>
  );
}

function BookRow({ book, classes, onChanged, onNotice }: { book: BookSummary; classes: ClassLite[]; onChanged: () => void; onNotice: (s: string | null) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const assigned = new Set(book.classes.map((c) => c.id));
  const isPublished = book.status === "published";

  const send = (method: string, url: string, body?: unknown) =>
    api<unknown>(url, { method, headers: body ? { "Content-Type": "application/json" } : undefined, body: body ? JSON.stringify(body) : undefined });

  async function run(fn: () => Promise<unknown>, msg?: string) {
    setBusy(true);
    setError(null);
    try {
      await fn();
      if (msg) onNotice(msg);
      await onChanged();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove() {
    if (!confirm(`Delete "${book.title}" and all its chapters and pages? This cannot be undone.`)) return;
    await run(() => send("DELETE", `/api/admin/books/${book.id}`), `Deleted "${book.title}".`);
  }

  return (
    <li className="py-3">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="min-w-0">
          <p className="font-medium">
            {book.title} {isPublished ? <Pill tone="good">Published</Pill> : <Pill tone="warn">Draft</Pill>}
          </p>
          <p className="text-sm text-slate-500">
            {book.subject}
            {book.author && ` · ${book.author}`} ·
            {book.totalChapters != null ? `${book.chapters} of ${book.totalChapters}` : book.chapters}
            chapter{book.chapters === 1 ? "" : "s"} ·
            {book.pages} page{book.pages === 1 ? "" : "s"}
          </p>
          <p className="text-sm text-slate-500">
            {assigned.size ? `Assigned to ${book.classes.map((c) => c.name).join(", ")}` : "Not assigned to any class yet"}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <Btn variant="ghost" onClick={() => setOpen((v) => !v)}>{open ? "Done" : "Assign"}</Btn>
          <Btn variant="ghost" disabled={busy} onClick={() => run(() => send("PATCH", `/api/admin/books/${book.id}`, { status: isPublished ? "draft" : "published" }))}>
            {isPublished ? "Unpublish" : "Publish"}
          </Btn>
          <Btn variant="danger" disabled={busy} onClick={remove}>Delete</Btn>
        </div>
      </div>
      {open && (
        <div className="mt-3 rounded-md border border-line bg-desk p-3 text-sm">
          <p className="mb-2 font-medium">Assign to classes</p>
          {classes.length === 0 ? (
            <p className="text-slate-600">No classes exist yet. Create a class first.</p>
          ) : (
            <div className="grid gap-1.5 sm:grid-cols-2">
              {classes.map((c) => (
                <label key={c.id} className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    checked={assigned.has(c.id)}
                    disabled={busy}
                    onChange={(e) => run(() => send("POST", `/api/admin/books/${book.id}/assign`, { classId: c.id, assigned: e.target.checked }))}
                  />
                  <span>{c.name}{c.teacher ? <span className="text-slate-500"> · {c.teacher}</span> : null}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      )}
      <ErrorNote message={error} />
    </li>
  );
}
