"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import { Btn, Busy, ErrorNote } from "./ui";
import PdfBookViewer from "./PdfBookViewer";

type Toc = {
  book: { id: string; title: string; subject: string; author: string; status: string };
  chapters: { id: string; title: string; chapterNumber: number; chapterOrder: number; bookFileId: string | null; pages: { passageId: string; title: string; pageNo: number; page: number }[] }[];
  files: { id: string; filename: string; mime_type: string; size_bytes: number }[];
  totalPages: number;
};
type PageData = { page: { id: string; title: string; text: string; chapterTitle: string; chapterOrder: number; pageNo: number } };

export default function BookReader({ bookId, onClose }: { bookId: string; onClose: () => void }) {
  const [toc, setToc] = useState<Toc | null>(null);
  const [cur, setCur] = useState(0);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turning, setTurning] = useState<"next" | "prev" | null>(null);
  const [view, setView] = useState<"pdf" | "text">("pdf");
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);

  useEffect(() => {
    api<Toc>(`/api/books/${bookId}`).then((r) => {
      setToc(r);
      setCur(0);
    }).catch((e) => setError((e as Error).message));
  }, [bookId]);

  const pages = useMemo(() => toc?.chapters.flatMap((c) => c.pages.map((p) => ({ ...p, chapterTitle: c.title, chapterNumber: c.chapterNumber, bookFileId: c.bookFileId }))) ?? [], [toc]);
  const current = pages[cur];

  const originalFile = useMemo(() => {
    if (!toc) return null;
    const byChapter = current?.bookFileId ? toc.files.find((f) => f.id === current.bookFileId) : undefined;
    return byChapter ?? toc.files[0] ?? null;
  }, [toc, current]);

  const go = useCallback((dir: "next" | "prev") => {
    setCur((c) => {
      const next = dir === "next" ? Math.min(pages.length - 1, c + 1) : Math.max(0, c - 1);
      if (next !== c) {
        setTurning(dir);
        setTimeout(() => setTurning(null), 220);
      }
      return next;
    });
  }, [pages.length]);

  useEffect(() => {
    if (view !== "text" || !current) return;
    setText(null);
    api<PageData>(`/api/books/${bookId}/page?passageId=${current.passageId}`)
      .then((r) => setText(r.page.text))
      .catch((e) => setError((e as Error).message));
  }, [bookId, current, view]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (view !== "text") return;
      if (e.key === "ArrowRight") go("next");
      else if (e.key === "ArrowLeft") go("prev");
      else if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, onClose, view]);

  if (error) return <ErrorNote message={error} />;
  if (!toc) return <Busy label="Opening the book…" />;

  const pdfFiles = toc.files.filter((f) => f.mime_type === "application/pdf" || f.filename.toLowerCase().endsWith(".pdf"));
  const activePdf = pdfFiles.find((f) => f.id === selectedFileId) ?? pdfFiles[0] ?? null;

  if (view === "pdf" && activePdf) {
    const pdfChapters = toc.chapters.map((c) => ({ id: c.id, title: `Chapter ${c.chapterNumber}: ${c.title}` }));
    return (
      <PdfBookViewer
        bookId={bookId}
        file={activePdf}
        files={pdfFiles}
        chapters={pdfChapters}
        onChapterSelect={(id) => {
          const ch = toc.chapters.find((c) => c.id === id);
          const idx = ch?.pages[0] ? pages.findIndex((p) => p.passageId === ch!.pages[0].passageId) : -1;
          if (idx >= 0) setCur(idx);
          setView("text");
        }}
        passageId={current?.passageId}
        onSelectFile={(id) => setSelectedFileId(id)}
        title={toc.book.title}
        subject={toc.book.subject}
        onText={() => setView("text")}
        onClose={onClose}
      />
    );
  }

  if (!current) return <Busy label="This book has no pages yet." />;

  const paragraphs = (text ?? "").split(/\n{2,}/).filter(Boolean);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm text-slate-600">{toc.book.subject}{toc.book.author ? ` · ${toc.book.author}` : ""}</p>
          <h2 className="text-xl font-semibold">{toc.book.title}</h2>
        </div>
        <div className="flex items-center gap-2">
          <label className="text-sm text-slate-600" htmlFor="book-jump">Jump to chapter</label>
          <select
            id="book-jump"
            className="max-w-[14rem] rounded-md border border-line bg-white px-2 py-1.5 text-sm"
            value={toc.chapters.findIndex((c) => c.id === toc.chapters.find((cc) => cc.pages.some((p) => p.passageId === current.passageId))?.id)}
            onChange={(e) => {
              const ch = toc.chapters[Number(e.target.value)];
              const idx = ch?.pages[0] ? pages.findIndex((p) => p.passageId === ch.pages[0].passageId) : -1;
              if (idx >= 0) setCur(idx);
            }}
          >
            {toc.chapters.map((c, i) => <option key={c.id} value={i}>Chapter {c.chapterNumber}: {c.title}</option>)}
          </select>
          {pdfFiles.length > 0 && <Btn variant="ghost" onClick={() => setView("pdf")}>Original PDF</Btn>}
          <Btn variant="ghost" onClick={onClose}>Close book</Btn>
        </div>
      </div>

      {originalFile && (
        <p className="text-sm">
          <a
            href={`/api/books/${bookId}/file/${originalFile.id}`}
            target="_blank"
            rel="noreferrer"
            className="text-accent underline underline-offset-2"
            title={`${originalFile.filename} · ${Math.max(1, Math.round(originalFile.size_bytes / 1024))} KB`}
          >
            Open original file ({originalFile.filename})
          </a>
        </p>
      )}

      <div className="flex items-center justify-center gap-2 text-sm text-slate-600">
        <button className="rounded-md px-2 py-1 hover:bg-desk disabled:opacity-40" onClick={() => go("prev")} disabled={cur === 0} aria-label="Previous page">‹ Prev</button>
        <span>Chapter {current.chapterNumber}: {current.chapterTitle} · page {cur + 1} of {pages.length}</span>
        <button className="rounded-md px-2 py-1 hover:bg-desk disabled:opacity-40" onClick={() => go("next")} disabled={cur >= pages.length - 1} aria-label="Next page">Next ›</button>
      </div>

      <div
        className="mx-auto max-w-2xl rounded-xl border border-line bg-[#fffdf8] p-6 shadow-md transition-transform duration-200 sm:p-10"
        style={turning ? { transform: `translateX(${turning === "next" ? "-16px" : "16px"})`, opacity: 0.55 } : undefined}
      >
        <p className="mb-1 text-xs uppercase tracking-wide text-slate-400">Chapter {current.chapterNumber}: {current.chapterTitle}</p>
        <div className="min-h-[20rem] font-display text-[18px] leading-8 text-ink">
          {text === null ? (
            <p className="text-sm text-slate-500">Turning the page…</p>
          ) : paragraphs.length ? (
            paragraphs.map((p, i) => <p key={i} className="mb-4 whitespace-pre-wrap">{p}</p>)
          ) : (
            <p className="text-sm text-slate-500">This page is blank.</p>
          )}
        </div>
        <p className="mt-6 text-center text-sm text-slate-400">{cur + 1}</p>
      </div>

      <div className="flex items-center justify-between">
        <Btn variant="ghost" onClick={() => go("prev")} disabled={cur === 0}>Previous page</Btn>
        <Btn onClick={() => go("next")} disabled={cur >= pages.length - 1}>Turn the page</Btn>
      </div>
      <p className="text-center text-xs text-slate-500">Tip: use the ← and → arrow keys to turn pages.</p>
    </div>
  );
}
