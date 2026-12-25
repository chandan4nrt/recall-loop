"use client";
import { useCallback, useEffect, useMemo, useState } from "react";
import { api } from "@/lib/client";
import { Btn, Busy, Card, Empty, ErrorNote } from "./ui";
import PdfBookViewer from "./PdfBookViewer";

type TocChapter = {
  id: string;
  title: string;
  chapterNumber: number;
  chapterOrder: number;
  bookFileId: string | null;
  pages: { passageId: string; title: string; pageNo: number; page: number }[];
};
type Toc = {
  book: { id: string; title: string; subject: string; author: string; status: string };
  chapters: TocChapter[];
  files: { id: string; filename: string; mime_type: string; size_bytes: number }[];
  classes: { id: string; name: string }[];
  totalPages: number;
};
type PageData = { page: { id: string; title: string; text: string; chapterTitle: string; chapterOrder: number; pageNo: number } };

export default function BookReader({ bookId, onClose }: { bookId: string; onClose: () => void }) {
  const [toc, setToc] = useState<Toc | null>(null);
  const [cur, setCur] = useState(0);
  const [text, setText] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [turning, setTurning] = useState<"next" | "prev" | null>(null);
  const [selectedFileId, setSelectedFileId] = useState<string | null>(null);
  const [selectedChapterId, setSelectedChapterId] = useState<string | null>(null);

  useEffect(() => {
    api<Toc>(`/api/books/${bookId}`).then((r) => {
      setToc(r);
      setCur(0);
      setSelectedChapterId(r.chapters[0]?.id ?? null);
      setSelectedFileId(r.chapters[0]?.bookFileId ?? r.files[0]?.id ?? null);
    }).catch((e) => setError((e as Error).message));
  }, [bookId]);

  const selectedChapter = useMemo(
    () => toc?.chapters.find((c) => c.id === selectedChapterId) ?? null,
    [toc, selectedChapterId],
  );

  const pages = useMemo(
    () => selectedChapter?.pages.map((p, i) => ({ ...p, chapterPageNo: i + 1, chapterTitle: selectedChapter.title, chapterNumber: selectedChapter.chapterNumber, bookFileId: selectedChapter.bookFileId })) ?? [],
    [selectedChapter],
  );
  const current = pages[cur];

  const originalFile = useMemo(() => {
    if (!toc) return null;
    const byChapter = current?.bookFileId ? toc.files.find((f) => f.id === current.bookFileId) : undefined;
    return byChapter ?? toc.files[0] ?? null;
  }, [toc, current]);

  const chooseChapter = useCallback((id: string) => {
    setSelectedChapterId(id);
    setCur(0);
    setText(null);
    const ch = toc?.chapters.find((c) => c.id === id);
    if (ch?.bookFileId) setSelectedFileId(ch.bookFileId);
  }, [toc]);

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
    if (!current) return;
    setText(null);
    api<PageData>(`/api/books/${bookId}/page?passageId=${current.passageId}`)
      .then((r) => setText(r.page.text))
      .catch((e) => setError((e as Error).message));
  }, [bookId, current]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (!selectedChapterId) return;
      if (e.key === "ArrowRight") go("next");
      else if (e.key === "ArrowLeft") go("prev");
      else if (e.key === "Escape") onClose();
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, onClose, selectedChapterId]);

  if (error) return <ErrorNote message={error} />;
  if (!toc) return <Busy label="Opening the book..." />;

  const pdfFiles = toc.files.filter((f) => f.mime_type === "application/pdf" || f.filename.toLowerCase().endsWith(".pdf"));
  const activePdf = (() => {
    const byChapter = selectedChapter?.bookFileId ? pdfFiles.find((f) => f.id === selectedChapter.bookFileId) : undefined;
    const bySelected = selectedFileId ? pdfFiles.find((f) => f.id === selectedFileId) : undefined;
    return byChapter ?? bySelected ?? pdfFiles[0] ?? null;
  })();
  const classLabel = toc.classes?.length ? toc.classes.map((c) => `Class ${c.name}`).join(", ") : "";

  if (activePdf) {
    const pdfChapters = toc.chapters.map((c) => ({ id: c.id, title: `Chapter ${c.chapterNumber}: ${c.title}` }));
    return (
      <PdfBookViewer
        bookId={bookId}
        file={activePdf}
        files={pdfFiles}
        chapters={pdfChapters}
        selectedChapterId={selectedChapterId}
        onChapterSelect={chooseChapter}
        passageId={current?.passageId}
        onSelectFile={(id) => setSelectedFileId(id)}
        title={toc.book.title}
        subject={toc.book.subject}
        onClose={onClose}
      />
    );
  }

  if (toc.chapters.length === 0) return <Empty>This book has no chapters yet.</Empty>;

  if (!selectedChapter) {
    return (
      <div className="space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm text-slate-600">{toc.book.subject}{toc.book.author ? ` · ${toc.book.author}` : ""}</p>
          <h2 className="text-xl font-semibold">{toc.book.title}</h2>
        </div>
          <div className="flex items-center gap-2">
            <Btn variant="ghost" onClick={onClose}>Close book</Btn>
          </div>
        </div>
        <Card title="Which chapter do you want to read?">
          <p className="mb-3 text-sm text-slate-600">
            {classLabel && <span className="mr-2 font-medium text-accent-deep">{classLabel}</span>}
            Choose a chapter to see its page list.
          </p>
          <ul className="divide-y divide-line">
            {toc.chapters.map((c) => (
              <li key={c.id} className="py-2">
                <button
                  type="button"
                  onClick={() => chooseChapter(c.id)}
                  className="flex w-full items-center justify-between gap-3 rounded-md px-2 py-2 text-left hover:bg-desk"
                >
                  <span className="font-medium">
                    {classLabel && <span className="mr-1.5 text-xs font-normal text-slate-500">{classLabel} ·</span>}
                    Chapter {c.chapterNumber}: {c.title}
                  </span>
                  <span className="shrink-0 text-xs text-slate-500">{c.pages.length} page{c.pages.length === 1 ? "" : "s"} {"->"}</span>
                </button>
              </li>
            ))}
          </ul>
        </Card>
      </div>
    );
  }

  if (!current) return <Empty>This chapter has no pages yet. Choose another chapter.</Empty>;

  const paragraphs = (text ?? "").split(/\n{2,}/).filter(Boolean);

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <p className="text-sm text-slate-600">{toc.book.subject}{toc.book.author ? ` · ${toc.book.author}` : ""}</p>
          <h2 className="text-xl font-semibold">{toc.book.title}</h2>
        </div>
        <div className="flex items-center gap-2">
           <Btn variant="ghost" onClick={() => setSelectedChapterId(null)}>Choose chapter</Btn>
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
        <button className="rounded-md px-2 py-1 hover:bg-desk disabled:opacity-40" onClick={() => go("prev")} disabled={cur === 0} aria-label="Previous page">{"<-"} Prev</button>
        <span>{classLabel && `${classLabel} · `}Chapter {current.chapterNumber}: {current.chapterTitle} · page {cur + 1} of {pages.length}</span>
        <button className="rounded-md px-2 py-1 hover:bg-desk disabled:opacity-40" onClick={() => go("next")} disabled={cur >= pages.length - 1} aria-label="Next page">Next {"->"}</button>
      </div>

      <div className="grid gap-4 lg:grid-cols-[18rem_minmax(0,1fr)]">
        <aside className="rounded-xl border border-line bg-white p-3 lg:max-h-[calc(100vh-14rem)] lg:overflow-y-auto">
          <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">Pages in Chapter {selectedChapter.chapterNumber}</p>
          <nav aria-label="Chapter page list" className="space-y-0.5">
            {pages.map((p, i) => {
              const active = i === cur;
              return (
                <button
                  key={p.passageId}
                  type="button"
                  onClick={() => setCur(i)}
                  className={`w-full rounded-md px-2 py-1.5 text-left text-sm ${active ? "bg-accent/10 font-medium text-accent-deep" : "text-slate-600 hover:bg-desk hover:text-ink"}`}
                  aria-current={active ? "page" : undefined}
                >
                  Page {p.chapterPageNo}{p.title && !/^Page\s+\d+$/i.test(p.title) ? `: ${p.title}` : ""}
                </button>
              );
            })}
          </nav>
        </aside>

        <div className="min-w-0">
          <div
            className="mx-auto max-w-2xl rounded-xl border border-line bg-[#fffdf8] p-6 shadow-md transition-transform duration-200 sm:p-10"
            style={turning ? { transform: `translateX(${turning === "next" ? "-16px" : "16px"})`, opacity: 0.55 } : undefined}
          >
            <p className="mb-1 text-xs uppercase tracking-wide text-slate-400">Chapter {current.chapterNumber}: {current.chapterTitle}</p>
            <div className="min-h-[20rem] font-display text-[18px] leading-8 text-ink">
              {text === null ? (
                <p className="text-sm text-slate-500">Turning the page...</p>
              ) : text.trim() ? (
                /<\/?[a-z][\s\S]*>/i.test(text)
                  ? <div className="prose prose-slate max-w-none" dangerouslySetInnerHTML={{ __html: text }} />
                  : paragraphs.map((p, i) => <p key={i} className="mb-4 whitespace-pre-wrap">{p}</p>)
              ) : (
                <p className="text-sm text-slate-500">This page is blank.</p>
              )}
            </div>
            <p className="mt-6 text-center text-sm text-slate-400">{cur + 1}</p>
          </div>

          <div className="mt-3 flex items-center justify-between">
            <Btn variant="ghost" onClick={() => go("prev")} disabled={cur === 0}>Previous page</Btn>
            <Btn onClick={() => go("next")} disabled={cur >= pages.length - 1}>Turn the page</Btn>
          </div>
          <p className="mt-2 text-center text-xs text-slate-500">Tip: use the {"<-"} and {"->"} arrow keys to turn pages.</p>
        </div>
      </div>
    </div>
  );
}







