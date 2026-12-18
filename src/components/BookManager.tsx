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
  const [chapterNumber, setChapterNumber] = useState("");
  const [selectedClassId, setSelectedClassId] = useState("");
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const list = books ?? [];
  const creatingBook = mode === "book" || target === "new";
  const selectedBook = list.find((book) => book.id === target);
  const validChapterNumber = Number.isInteger(Number(chapterNumber)) && Number(chapterNumber) >= 1 && Number(chapterNumber) <= 80;
  const validChapterOrder = Number.isInteger(Number(chapterOrder)) && Number(chapterOrder) >= 1 && Number(chapterOrder) <= 80;
  const ready =
    Boolean(file) &&
    validChapterNumber &&
    validChapterOrder &&
    (creatingBook ? title.trim().length >= 1 && subject.trim().length >= 1 : true);

  function reset() {
    setFile(null);
    setChapterTitle("");
    setChapterOrder("");
    setChapterNumber("");
    setTotalChapters("");
    setSelectedClassId("");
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
      form.set("chapterNumber", chapterNumber.trim());
      form.set("chapterOrder", chapterOrder.trim());
      if (mode === "chapter") {
        if (!creatingBook) form.set("bookId", target);
        if (chapterTitle.trim()) form.set("chapterTitle", chapterTitle.trim());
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
      for (const classId of creatingBook && selectedClassId ? [selectedClassId] : []) {
        try {
          if (!data.bookId) throw new Error("The upload response did not include a book id.");
          await post(`/api/admin/books/${data.bookId}/assign`, { classId });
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
                {b.title} — {b.subject} · {b.classes.map((c) => c.name).join(", ") || "Unassigned"}
              </option>
            ))}
          </select>
          {!creatingBook && selectedBook && (
            <span className="mt-1 block text-xs text-slate-500">
              Class assignment stays with this book: {selectedBook.classes.map((c) => c.name).join(", ") || "Unassigned"}.
            </span>
          )}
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

      <div className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{mode === "book" ? "First chapter number" : "Chapter number"} <span className="text-red-700">*</span></span>
          <input className={inputCls} type="number" min={1} max={80} step={1} required value={chapterNumber} onChange={(e) => setChapterNumber(e.target.value)} placeholder="e.g. 1" />
          {mode === "book" && <span className="mt-1 block text-xs text-slate-500">The detected chapters are numbered sequentially from this value.</span>}
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">{mode === "book" ? "First chapter index" : "Chapter index"} <span className="text-red-700">*</span></span>
          <input className={inputCls} type="number" min={1} max={80} step={1} required value={chapterOrder} onChange={(e) => setChapterOrder(e.target.value)} placeholder="e.g. 1" />
          {mode === "book" && <span className="mt-1 block text-xs text-slate-500">Detected chapters will receive consecutive indexes from this value.</span>}
        </label>
      </div>

      {mode === "chapter" && (
        <div className="mt-3">
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Chapter title (optional)</span>
            <input className={inputCls} value={chapterTitle} onChange={(e) => setChapterTitle(e.target.value)} placeholder="Auto-detected from the file" />
          </label>
        </div>
      )}

      {creatingBook && (
        <fieldset className="mt-3 rounded-md border border-line p-3">
          <legend className="px-1 text-sm font-medium">Assign book to a class (optional)</legend>
          <p className="mb-2 text-xs text-slate-500">A book belongs to one class. Students in any section of that class can access it, including chapters added later.</p>
          {classes.length === 0 ? (
            <p className="text-sm text-slate-600">No classes are available. Create a class first, or assign this book from the Library later.</p>
          ) : (
            <select className={inputCls} value={selectedClassId} disabled={busy} onChange={(event) => setSelectedClassId(event.target.value)} aria-label="Assign book to class">
              <option value="">Unassigned</option>
              {classes.map((classItem) => (
                <option key={classItem.id} value={classItem.id}>
                  {classItem.name}{classItem.teacher ? ` · ${classItem.teacher}` : ""}
                </option>
              ))}
            </select>
          )}
        </fieldset>
      )}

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
  const [showChapters, setShowChapters] = useState(false);
  const [editingChapterId, setEditingChapterId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const assignedClassId = book.classes[0]?.id ?? "";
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
            {assignedClassId ? `Assigned to ${book.classes[0].name}` : "Not assigned to any class yet"}
          </p>
        </div>
        <div className="flex shrink-0 flex-wrap items-center gap-1.5">
          <Btn variant="ghost" onClick={() => setShowChapters((v) => !v)}>{showChapters ? "Hide chapters" : "Chapters"}</Btn>
          <Btn variant="ghost" onClick={() => setOpen((v) => !v)}>{open ? "Done" : "Assign"}</Btn>
          <Btn variant="ghost" disabled={busy} onClick={() => run(() => send("PATCH", `/api/admin/books/${book.id}`, { status: isPublished ? "draft" : "published" }))}>
            {isPublished ? "Unpublish" : "Publish"}
          </Btn>
          <Btn variant="danger" disabled={busy} onClick={remove}>Delete</Btn>
        </div>
      </div>
      {showChapters && (
        <div className="mt-3 rounded-md border border-line bg-desk p-3 text-sm">
          {book.chapterList.length === 0 ? (
            <p className="text-slate-600">No chapters have been added to this book yet.</p>
          ) : (
            <ol className="space-y-2">
              {book.chapterList.map((chapter) => (
                <li key={chapter.id} className="rounded border border-line bg-white p-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span><strong>Chapter {chapter.chapterNumber}</strong> · Index {chapter.chapterOrder}: {chapter.title} <span className="text-slate-500">({chapter.pages} page{chapter.pages === 1 ? "" : "s"})</span></span>
                    <Btn variant="ghost" disabled={busy} onClick={() => setEditingChapterId((current) => current === chapter.id ? null : chapter.id)}>
                      {editingChapterId === chapter.id ? "Cancel" : "Edit"}
                    </Btn>
                  </div>
                  {editingChapterId === chapter.id && (
                    <ChapterEditForm
                      bookId={book.id}
                      chapterId={chapter.id}
                      onSaved={() => {
                        setEditingChapterId(null);
                        void onChanged();
                      }}
                    />
                  )}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
      {open && (
        <div className="mt-3 rounded-md border border-line bg-desk p-3 text-sm">
          <p className="mb-2 font-medium">Assign to one class</p>
          <p className="mb-2 text-xs text-slate-500">Students in all sections of the selected class can access this book.</p>
          {classes.length === 0 ? (
            <p className="text-slate-600">No classes exist yet. Create a class first.</p>
          ) : (
            <select
              className={inputCls}
              value={assignedClassId}
              disabled={busy}
              onChange={(event) => run(
                () => send("POST", `/api/admin/books/${book.id}/assign`, { classId: event.target.value || null }),
                event.target.value ? "Book class updated." : "Book unassigned.",
              )}
              aria-label={`Assign ${book.title} to a class`}
            >
              <option value="">Unassigned</option>
              {classes.map((c) => (
                <option key={c.id} value={c.id}>{c.name}{c.teacher ? ` · ${c.teacher}` : ""}</option>
              ))}
            </select>
          )}
        </div>
      )}
      <ErrorNote message={error} />
    </li>
  );
}

function ChapterEditForm({ bookId, chapterId, onSaved }: { bookId: string; chapterId: string; onSaved: () => void }) {
  const [title, setTitle] = useState("");
  const [chapterNumber, setChapterNumber] = useState("");
  const [chapterOrder, setChapterOrder] = useState("");
  const [content, setContent] = useState("");
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const url = `/api/admin/books/${bookId}/chapters/${chapterId}`;

  useEffect(() => {
    api<{ chapter: { title: string; chapterNumber: number; chapterOrder: number; content: string } }>(url)
      .then(({ chapter }) => {
        setTitle(chapter.title);
        setChapterNumber(String(chapter.chapterNumber));
        setChapterOrder(String(chapter.chapterOrder));
        setContent(chapter.content);
      })
      .catch((e) => setError((e as Error).message))
      .finally(() => setLoading(false));
  }, [url]);

  async function save() {
    setBusy(true);
    setError(null);
    try {
      await api<unknown>(url, {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ title, chapterNumber: Number(chapterNumber), chapterOrder: Number(chapterOrder), content }),
      });
      onSaved();
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  if (loading) return <Busy label="Loading chapter…" />;
  return (
    <div className="mt-3 space-y-3 border-t border-line pt-3">
      <div className="grid gap-3 sm:grid-cols-3">
        <label>
          <span className="mb-1 block text-xs font-medium">Chapter title</span>
          <input className={inputCls} maxLength={120} value={title} onChange={(e) => setTitle(e.target.value)} />
        </label>
        <label>
          <span className="mb-1 block text-xs font-medium">Chapter number</span>
          <input className={inputCls} type="number" min={1} max={80} step={1} value={chapterNumber} onChange={(e) => setChapterNumber(e.target.value)} />
        </label>
        <label>
          <span className="mb-1 block text-xs font-medium">Chapter index</span>
          <input className={inputCls} type="number" min={1} max={80} step={1} value={chapterOrder} onChange={(e) => setChapterOrder(e.target.value)} />
        </label>
      </div>
      <label className="block">
        <span className="mb-1 block text-xs font-medium">Chapter content</span>
        <textarea className={`${inputCls} min-h-56`} maxLength={2800000} value={content} onChange={(e) => setContent(e.target.value)} />
      </label>
      <ErrorNote message={error} />
      <Btn disabled={busy || !title.trim() || !content.trim()} onClick={save}>{busy ? "Saving…" : "Save chapter"}</Btn>
    </div>
  );
}
