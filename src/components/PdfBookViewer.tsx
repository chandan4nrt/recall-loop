"use client";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { PDFDocumentProxy, RenderTask } from "pdfjs-dist";
import { Btn, Busy, ErrorNote } from "./ui";

export type PdfFile = { id: string; filename: string; mime_type: string; size_bytes: number };
export type PdfChapter = { id: string; title: string };

type Rect = { left: number; top: number; width: number; height: number; color: string; underline: boolean };
type Selection = { text: string; anchor: Rect };
type MeaningState = { text: string; loading: boolean; result: string | null; error: string | null };
type Point = { x: number; y: number };
type Stroke = { pageNo: number; points: Point[]; color: string; width: number };

const ERASER_RADIUS = 8;

function pointSegmentDistanceSquared(point: Point, start: Point, end: Point) {
  const dx = end.x - start.x;
  const dy = end.y - start.y;
  const lengthSquared = dx * dx + dy * dy;
  if (lengthSquared === 0) {
    const px = point.x - start.x;
    const py = point.y - start.y;
    return px * px + py * py;
  }
  const projection = Math.max(0, Math.min(1, ((point.x - start.x) * dx + (point.y - start.y) * dy) / lengthSquared));
  const px = point.x - (start.x + projection * dx);
  const py = point.y - (start.y + projection * dy);
  return px * px + py * py;
}

function segmentsIntersect(a: Point, b: Point, c: Point, d: Point) {
  const cross = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  const onSegment = (p: Point, q: Point, r: Point) =>
    r.x >= Math.min(p.x, q.x) - 1e-8 &&
    r.x <= Math.max(p.x, q.x) + 1e-8 &&
    r.y >= Math.min(p.y, q.y) - 1e-8 &&
    r.y <= Math.max(p.y, q.y) + 1e-8;
  const abC = cross(a, b, c);
  const abD = cross(a, b, d);
  const cdA = cross(c, d, a);
  const cdB = cross(c, d, b);
  if (Math.abs(abC) <= 1e-8 && onSegment(a, b, c)) return true;
  if (Math.abs(abD) <= 1e-8 && onSegment(a, b, d)) return true;
  if (Math.abs(cdA) <= 1e-8 && onSegment(c, d, a)) return true;
  if (Math.abs(cdB) <= 1e-8 && onSegment(c, d, b)) return true;
  return ((abC > 0 && abD < 0) || (abC < 0 && abD > 0)) && ((cdA > 0 && cdB < 0) || (cdA < 0 && cdB > 0));
}

function segmentDistanceSquared(a: Point, b: Point, c: Point, d: Point) {
  if (segmentsIntersect(a, b, c, d)) return 0;
  return Math.min(
    pointSegmentDistanceSquared(a, c, d),
    pointSegmentDistanceSquared(b, c, d),
    pointSegmentDistanceSquared(c, a, b),
    pointSegmentDistanceSquared(d, a, b),
  );
}

const WORD = /[A-Za-z0-9'’\-]/;

/* Highlight colours the reader can pick from. All semi-transparent so the text underneath stays readable. */
const HIGHLIGHT_COLORS = [
  "#fbbf2422", // yellow (default)
  "#34d39922", // green
  "#60a5fa22", // blue
  "#f8717122", // red
  "#fb923c22", // orange
] as const;

const HIGHLIGHTER_COLORS = [
  { name: "Yellow", value: "#fef08a" },
  { name: "Green", value: "#bbf7d0" },
  { name: "Blue", value: "#bfdbfe" },
  { name: "Pink", value: "#fecdd3" },
  { name: "Purple", value: "#ddd6fe" },
] as const;

/** Renders the original PDF page by page with a selectable text layer, word/sentence highlighting, and "Meaning". */
export default function PdfBookViewer({
  bookId,
  file,
  files,
  onSelectFile,
  title,
  subject,
  chapters = [],
  onChapterSelect,
  selectedChapterId,
  passageId,
  onClose,
}: {
  bookId: string;
  file: PdfFile;
  files: PdfFile[];
  onSelectFile: (id: string) => void;
  title: string;
  subject: string;
  chapters?: PdfChapter[];
  onChapterSelect?: (chapterId: string) => void;
  selectedChapterId?: string | null;
  passageId?: string;
  onClose: () => void;
}) {
  const wrapRef = useRef<HTMLDivElement | null>(null);
  const pageViewportRef = useRef<HTMLDivElement | null>(null);
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const textLayerRef = useRef<HTMLDivElement | null>(null);
  const docRef = useRef<PDFDocumentProxy | null>(null);
  const taskRef = useRef<RenderTask | null>(null);

  const [numPages, setNumPages] = useState(0);
  const [pageNo, setPageNo] = useState(1);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [sel, setSel] = useState<Selection | null>(null);
  const [highlight, setHighlight] = useState<Rect[]>([]);
  const [meaning, setMeaning] = useState<MeaningState | null>(null);
  const [fullscreen, setFullscreen] = useState(false);
  const [notice, setNotice] = useState<{ text: string; kind: "ok" | "error" } | null>(null);
  const [hlColor, setHlColor] = useState<string>(HIGHLIGHT_COLORS[0]);
  const [hlUnderline, setHlUnderline] = useState(false);
  const [zoomLevel, setZoomLevel] = useState(1);
  const [rotation, setRotation] = useState(0);
  const [sidebarOpen, setSidebarOpen] = useState(chapters.length > 0);
  const [annotationMode, setAnnotationMode] = useState<"pen" | "highlighter" | "eraser" | null>(null);
  const [drawColor, setDrawColor] = useState("#ef4444");
  const [highlighterColor, setHighlighterColor] = useState<string>(HIGHLIGHTER_COLORS[0].value);
  const [meaningLang, setMeaningLang] = useState<"hindi" | "english" | null>(null);
  const drawCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const drawPointsRef = useRef<Stroke[]>([]);
  const currentStrokeRef = useRef<Stroke | null>(null);
  const activePointerIdRef = useRef<number | null>(null);
  const lastEraserPointRef = useRef<Point | null>(null);

  const redrawStrokes = useCallback((ctx: CanvasRenderingContext2D) => {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, ctx.canvas.width, ctx.canvas.height);
    const rect = ctx.canvas.getBoundingClientRect();
    const dpr = rect.width > 0 ? ctx.canvas.width / rect.width : 1;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    for (const stroke of drawPointsRef.current) {
      if (stroke.pageNo !== pageNo || stroke.points.length < 2) continue;
      ctx.beginPath();
      ctx.moveTo(stroke.points[0].x, stroke.points[0].y);
      for (let i = 1; i < stroke.points.length; i++) ctx.lineTo(stroke.points[i].x, stroke.points[i].y);
      ctx.strokeStyle = stroke.color;
      ctx.lineWidth = stroke.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    }
  }, [pageNo]);

  const resizeDrawCanvas = useCallback(() => {
    const canvas = drawCanvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const rect = wrap.getBoundingClientRect();
    canvas.style.width = `${rect.width}px`;
    canvas.style.height = `${rect.height}px`;
    const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
    canvas.width = Math.floor(rect.width * dpr);
    canvas.height = Math.floor(rect.height * dpr);
    const ctx = canvas.getContext("2d");
    if (ctx) redrawStrokes(ctx);
  }, [redrawStrokes]);

  // Load the PDF bytes once, then let pdf.js render pages on demand.
  useEffect(() => {
    let cancelled = false;
    docRef.current?.destroy();
    docRef.current = null;
    setReady(false);
    setLoading(true);
    setError(null);
    setNumPages(0);
    setPageNo(1);
    setSel(null);
    setHighlight([]);
    setMeaning(null);

    (async () => {
      try {
        const res = await fetch(`/api/books/${bookId}/file/${file.id}`, { credentials: "same-origin" });
        if (!res.ok) {
          const data = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(data.error || `Could not open the file (${res.status}).`);
        }
        const data = new Uint8Array(await res.arrayBuffer());
        const pdfjs = await import("pdfjs-dist");
        pdfjs.GlobalWorkerOptions.workerSrc = "/pdf.worker.min.js";
        const doc = await pdfjs.getDocument({ data }).promise;
        if (cancelled) {
          await doc.destroy();
          return;
        }
        docRef.current = doc;
        setNumPages(doc.numPages);
        setReady(true);
      } catch (e) {
        if (!cancelled) setError((e as Error).message);
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();

    return () => {
      cancelled = true;
      taskRef.current?.cancel();
      taskRef.current = null;
      docRef.current?.destroy();
      docRef.current = null;
    };
  }, [bookId, file.id]);

  const draw = useCallback(async () => {
    const doc = docRef.current;
    const canvas = canvasRef.current;
    const textLayer = textLayerRef.current;
    const wrap = wrapRef.current;
    const pageViewport = pageViewportRef.current;
    if (!doc || !canvas || !textLayer || !wrap || !pageViewport) return;

    setSel(null);
    setHighlight([]);
    setMeaning(null);

    try {
      taskRef.current?.cancel();
      const page = await doc.getPage(pageNo);
      const pdfjs = await import("pdfjs-dist");

      const base = page.getViewport({ scale: 1, rotation });
      // Give the page as much horizontal room as possible so text stays readable.
      const maxWidth = fullscreen ? 1900 : 1400;
      const viewportStyles = window.getComputedStyle(pageViewport);
      const horizontalPadding =
        (Number.parseFloat(viewportStyles.paddingLeft) || 0) +
        (Number.parseFloat(viewportStyles.paddingRight) || 0);
      const viewportWidth = pageViewport.clientWidth - horizontalPadding;
      const available = Math.min(viewportWidth > 0 ? viewportWidth : 1100, maxWidth);
      const baseScale = Math.min(available / base.width, fullscreen ? 4.5 : 3.5);
      const scale = baseScale * zoomLevel;
      const viewport = page.getViewport({ scale, rotation });

      const dpr = typeof window !== "undefined" ? window.devicePixelRatio || 1 : 1;
      canvas.width = Math.floor(viewport.width * dpr);
      canvas.height = Math.floor(viewport.height * dpr);
      canvas.style.width = `${viewport.width}px`;
      canvas.style.height = `${viewport.height}px`;

      wrap.style.width = `${viewport.width}px`;
      textLayer.innerHTML = "";
      textLayer.style.width = `${viewport.width}px`;
      textLayer.style.height = `${viewport.height}px`;
      textLayer.style.setProperty("--scale-factor", String(scale));

      const ctx = canvas.getContext("2d");
      if (!ctx) throw new Error("Canvas is unavailable in this browser.");
      const task = page.render({
        canvasContext: ctx,
        viewport,
        transform: dpr !== 1 ? [dpr, 0, 0, dpr, 0, 0] : undefined,
      });
      taskRef.current = task;
      await task.promise;

      const textContent = await page.getTextContent();
      await pdfjs.renderTextLayer({ textContentSource: textContent, container: textLayer, viewport }).promise;
      resizeDrawCanvas();
    } catch (e) {
      const name = (e as { name?: string }).name;
      if (name !== "RenderingCancelledException" && name !== "AbortException") setError((e as Error).message);
    }
  }, [pageNo, zoomLevel, rotation, fullscreen, resizeDrawCanvas]);

  useEffect(() => {
    if (ready) void draw();
  }, [ready, draw]);

  const readSelection = useCallback(() => {
    const textLayer = textLayerRef.current;
    const wrap = wrapRef.current;
    if (!textLayer || !wrap) return;
    const selection = window.getSelection();
    if (!selection || selection.rangeCount === 0) return;
    const range = selection.getRangeAt(0);
    if (!textLayer.contains(range.commonAncestorContainer)) return;
    const text = selection.toString().replace(/\s+/g, " ").trim();
    if (!text) return;

    const wrapRect = wrap.getBoundingClientRect();
    const rects: Rect[] = [];
    for (const r of Array.from(range.getClientRects())) {
      if (r.width <= 0 || r.height <= 0) continue;
      rects.push({ left: r.left - wrapRect.left, top: r.top - wrapRect.top, width: r.width, height: r.height, color: hlColor, underline: hlUnderline });
    }
    const first = range.getBoundingClientRect();
    setHighlight(rects);
    setSel({ text, anchor: { left: first.left, top: Math.max(8, first.top - 46), width: first.width, height: first.height, color: hlColor, underline: hlUnderline } });
    setMeaning(null);
    setMeaningLang(null);
  }, [hlColor, hlUnderline]);

  const selectWordAt = useCallback(
    (x: number, y: number) => {
      const textLayer = textLayerRef.current;
      if (!textLayer) return;
      const anyDoc = document as Document & {
        caretRangeFromPoint?: (x: number, y: number) => Range | null;
        caretPositionFromPoint?: (x: number, y: number) => { offsetNode: Node; offset: number } | null;
      };
      let node: Node | null = null;
      let offset = 0;
      if (anyDoc.caretRangeFromPoint) {
        const r = anyDoc.caretRangeFromPoint(x, y);
        if (r) {
          node = r.startContainer;
          offset = r.startOffset;
        }
      } else if (anyDoc.caretPositionFromPoint) {
        const p = anyDoc.caretPositionFromPoint(x, y);
        if (p) {
          node = p.offsetNode;
          offset = p.offset;
        }
      }
      if (node && node.nodeType === Node.ELEMENT_NODE) {
        const child = node.childNodes[Math.min(offset, node.childNodes.length - 1)];
        if (child && child.nodeType === Node.TEXT_NODE) {
          node = child;
          offset = 0;
        }
      }
      if (!node || node.nodeType !== Node.TEXT_NODE || !textLayer.contains(node)) {
        setSel(null);
        setHighlight([]);
        window.getSelection()?.removeAllRanges();
        return;
      }
      const value = node.textContent ?? "";
      let start = offset;
      let end = offset;
      while (start > 0 && WORD.test(value[start - 1])) start--;
      while (end < value.length && WORD.test(value[end])) end++;
      if (start === end) {
        setSel(null);
        setHighlight([]);
        return;
      }
      const range = document.createRange();
      range.setStart(node, start);
      range.setEnd(node, end);
      const s = window.getSelection();
      s?.removeAllRanges();
      s?.addRange(range);
      readSelection();
    },
    [readSelection],
  );

  const onTextMouseUp = useCallback(
    (e: React.MouseEvent) => {
      const selection = window.getSelection();
      if (selection && !selection.isCollapsed && selection.toString().trim()) {
        readSelection();
        return;
      }
      selectWordAt(e.clientX, e.clientY);
    },
    [readSelection, selectWordAt],
  );

  const clearSelection = useCallback(() => {
    window.getSelection()?.removeAllRanges();
    setSel(null);
    setHighlight([]);
    setMeaningLang(null);
    setMeaning(null);
  }, []);

  const askMeaning = useCallback(async () => {
    if (!sel || !meaningLang) return;
    const text = sel.text;
    setMeaning({ text, loading: true, result: null, error: null });
    try {
      const res = await fetch("/api/books/meaning", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ text, title, subject, lang: meaningLang }),
      });
      const data = (await res.json().catch(() => ({}))) as { meaning?: string; error?: string; hint?: string };
      if (!res.ok) throw new Error(data.hint ? `${data.error ?? "Failed"} ${data.hint}` : data.error || `Could not get a meaning (${res.status}).`);
      setMeaning({ text, loading: false, result: data.meaning ?? "", error: null });
    } catch (e) {
      setMeaning({ text, loading: false, result: null, error: (e as Error).message });
    }
  }, [sel, title, subject, meaningLang]);

  const saveToDictionary = useCallback(async () => {
    if (!sel || !meaning?.result || !passageId) return;
    try {
      const res = await fetch("/api/dictionary", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          passageId,
          term: sel.text,
          meaning: meaning.result,
          ownLanguageMeaning: "",
          example: "",
          scopeType: "subject",
          scopeKey: subject,
        }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || "Could not save to your dictionary.");
      }
      setNotice({ text: "Added to your personal dictionary.", kind: "ok" });
    } catch (e) {
      setNotice({ text: (e as Error).message, kind: "error" });
    }
    setTimeout(() => setNotice(null), 2000);
  }, [sel, meaning?.result, passageId, subject]);

  const go = useCallback((dir: number) => {
    setPageNo((p) => Math.max(1, p + dir));
  }, []);

  const handleDownload = useCallback(() => {
    const link = document.createElement("a");
    link.href = `/api/books/${bookId}/file/${file.id}`;
    link.download = file.filename;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  }, [bookId, file.id, file.filename]);

  const strokeColor = useMemo(() => {
    if (annotationMode === "eraser") return "#ffffff";
    if (annotationMode === "highlighter") {
      const color = highlighterColor.slice(1);
      const red = parseInt(color.slice(0, 2), 16);
      const green = parseInt(color.slice(2, 4), 16);
      const blue = parseInt(color.slice(4, 6), 16);
      return `rgba(${red}, ${green}, ${blue}, 0.24)`;
    }
    return drawColor;
  }, [annotationMode, drawColor, highlighterColor]);

  const textHeightAtPoint = useCallback((clientX: number, clientY: number) => {
    const spans = textLayerRef.current?.querySelectorAll("span");
    if (!spans) return 6;
    for (const span of spans) {
      const rect = span.getBoundingClientRect();
      if (
        rect.width > 0 &&
        rect.height > 0 &&
        clientX >= rect.left &&
        clientX <= rect.right &&
        clientY >= rect.top &&
        clientY <= rect.bottom
      ) {
        return rect.height;
      }
    }
    return 6;
  }, []);

  const eraseStrokes = useCallback((start: Point, end: Point) => {
    const oldStrokes = drawPointsRef.current;
    const nextStrokes = oldStrokes.filter((stroke) => {
      if (stroke.pageNo !== pageNo) return true;
      const radius = ERASER_RADIUS + stroke.width / 2;
      const radiusSquared = radius * radius;
      if (stroke.points.length === 1) {
        return pointSegmentDistanceSquared(stroke.points[0], start, end) > radiusSquared;
      }
      for (let i = 1; i < stroke.points.length; i++) {
        if (segmentDistanceSquared(stroke.points[i - 1], stroke.points[i], start, end) <= radiusSquared) return false;
      }
      return true;
    });
    if (nextStrokes.length === oldStrokes.length) return;
    drawPointsRef.current = nextStrokes;
    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (ctx) redrawStrokes(ctx);
  }, [pageNo, redrawStrokes]);

  const startDraw = useCallback(
    (e: PointerEvent) => {
      const canvas = drawCanvasRef.current;
      if (!canvas || annotationMode === null || e.button !== 0) return;
      const rect = canvas.getBoundingClientRect();
      const point = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      activePointerIdRef.current = e.pointerId;
      canvas.setPointerCapture(e.pointerId);
      if (annotationMode === "eraser") {
        currentStrokeRef.current = null;
        lastEraserPointRef.current = point;
        eraseStrokes(point, point);
        return;
      }
      lastEraserPointRef.current = null;
      currentStrokeRef.current = {
        pageNo,
        points: [point],
        color: strokeColor,
        width: annotationMode === "highlighter" ? textHeightAtPoint(e.clientX, e.clientY) : 3,
      };
    },
    [annotationMode, pageNo, strokeColor, textHeightAtPoint, eraseStrokes]
  );

  const moveDraw = useCallback(
    (e: PointerEvent) => {
      const canvas = drawCanvasRef.current;
      if (!canvas || annotationMode === null || activePointerIdRef.current !== e.pointerId) return;
      const rect = canvas.getBoundingClientRect();
      const point = { x: e.clientX - rect.left, y: e.clientY - rect.top };
      if (annotationMode === "eraser") {
        const lastPoint = lastEraserPointRef.current;
        if (lastPoint) eraseStrokes(lastPoint, point);
        lastEraserPointRef.current = point;
        return;
      }
      if (!currentStrokeRef.current) return;
      currentStrokeRef.current.points.push(point);
      const ctx = canvas.getContext("2d");
      if (!ctx) return;
      const pts = currentStrokeRef.current.points;
      const dpr = canvas.width / rect.width;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.beginPath();
      ctx.moveTo(pts[pts.length - 2].x, pts[pts.length - 2].y);
      ctx.lineTo(point.x, point.y);
      ctx.strokeStyle = currentStrokeRef.current.color;
      ctx.lineWidth = currentStrokeRef.current.width;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.stroke();
    },
    [annotationMode, eraseStrokes]
  );

  const endDraw = useCallback((e: PointerEvent) => {
    if (activePointerIdRef.current !== e.pointerId) return;
    if (currentStrokeRef.current && currentStrokeRef.current.points.length > 0) {
      drawPointsRef.current = [...drawPointsRef.current, currentStrokeRef.current];
    }
    currentStrokeRef.current = null;
    lastEraserPointRef.current = null;
    activePointerIdRef.current = null;
    const canvas = drawCanvasRef.current;
    if (canvas?.hasPointerCapture(e.pointerId)) canvas.releasePointerCapture(e.pointerId);
  }, []);

  const clearDrawings = useCallback(() => {
    drawPointsRef.current = [];
    currentStrokeRef.current = null;
    lastEraserPointRef.current = null;
    activePointerIdRef.current = null;
    const canvas = drawCanvasRef.current;
    const ctx = canvas?.getContext("2d");
    if (canvas && ctx) {
      redrawStrokes(ctx);
    }
  }, [redrawStrokes]);

  useEffect(() => {
    const canvas = drawCanvasRef.current;
    if (!canvas) return;
    canvas.addEventListener("pointerdown", startDraw);
    canvas.addEventListener("pointermove", moveDraw);
    canvas.addEventListener("pointerup", endDraw);
    canvas.addEventListener("pointercancel", endDraw);
    return () => {
      canvas.removeEventListener("pointerdown", startDraw);
      canvas.removeEventListener("pointermove", moveDraw);
      canvas.removeEventListener("pointerup", endDraw);
      canvas.removeEventListener("pointercancel", endDraw);
    };
  }, [startDraw, moveDraw, endDraw]);

  useEffect(() => {
    if (numPages > 0 && pageNo > numPages) setPageNo(numPages);
  }, [numPages, pageNo]);

  useEffect(() => {
    function onKey(e: KeyboardEvent) {
      if (e.key === "ArrowRight" || e.key === "PageDown") go(1);
      else if (e.key === "ArrowLeft" || e.key === "PageUp") go(-1);
      else if (e.key === "Escape") {
        if (fullscreen) setFullscreen(false);
        else if (sel) clearSelection();
        else onClose();
      }
    }
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [go, onClose, sel, clearSelection]);

  if (error) {
    return (
      <div className="space-y-3">
        <ErrorNote message={error} />
        <div className="flex gap-2">
          <Btn variant="ghost" onClick={onClose}>Close book</Btn>
        </div>
      </div>
    );
  }

  const zoomPct = Math.round(zoomLevel * 100);

  return (
    <div
      className={`flex gap-3 ${fullscreen ? "fixed inset-0 z-50 overflow-auto bg-white p-2 md:p-3" : ""}`}
    >
      {/* Left sidebar with chapter navigation */}
      {chapters.length > 0 && sidebarOpen && (
        <aside
          className="hidden md:flex flex-col border-r border-line bg-white w-64 shrink-0"
          aria-label="Chapters"
        >
          <div className="p-4 border-b border-line">
            <h2 className="text-sm font-semibold text-slate-700">{title}</h2>
            <p className="text-xs text-slate-500 mt-1">{subject}</p>
          </div>
          <nav className="p-3 space-y-1 overflow-y-auto" aria-label="Chapter list">
            {chapters.map((ch) => {
              const active = selectedChapterId === ch.id;
              return (
                <button
                  key={ch.id}
                  onClick={() => onChapterSelect?.(ch.id)}
                  className={`flex w-full items-center justify-between rounded-md px-2 py-1.5 text-left text-sm transition-colors ${active ? "bg-accent-soft text-accent-deep" : "text-slate-600 hover:bg-desk hover:text-slate-900"}`}
                  aria-label={`Chapter: ${ch.title}`}
                  aria-pressed={active}
                >
                  <span className="truncate">{ch.title}</span>
                  <span className={`text-[10px] ${active ? "text-accent-deep" : "text-slate-400"}`}>{active ? "Current" : "Open"}</span>
                </button>
              );
            })}
          </nav>
          <div className="p-3 text-xs text-slate-400 border-t border-line">
            Downloaded complete book
          </div>
        </aside>
      )}

      <div className="flex-1 flex flex-col min-w-0 min-h-0">
        <div className="sticky top-0 z-20 shrink-0 bg-white">
          {/* Top toolbar */}
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line bg-white p-3 shadow-sm">
            <div className="flex items-center gap-3">
              <button
                onClick={() => setSidebarOpen((s) => !s)}
                className="md:hidden p-1.5 rounded-md hover:bg-desk text-slate-600"
                aria-label={sidebarOpen ? "Hide chapters" : "Show chapters"}
              >
                {sidebarOpen ? "‹" : "≡"}
              </button>
              <div>
                <p className="text-xs text-slate-500">{subject}</p>
                <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
              </div>
            </div>

            <div className="flex items-center gap-1" role="group" aria-label="Zoom controls">
              <span className="text-xs text-slate-600">Zoom</span>
              <button
                className="rounded-md p-1.5 text-slate-600 hover:bg-desk"
                onClick={() => setZoomLevel((z) => Math.max(0.5, z - 0.25))}
                aria-label="Zoom out"
              >
                −
              </button>
              <span className="text-xs text-slate-600 font-mono">{zoomPct}%</span>
              <button
                className="rounded-md p-1.5 text-slate-600 hover:bg-desk"
                onClick={() => setZoomLevel((z) => Math.min(3, z + 0.25))}
                aria-label="Zoom in"
              >
                +
              </button>
            </div>

            <div className="flex items-center gap-1">
              {files.length > 1 && (
                <select
                  className="max-w-[16rem] rounded-md border border-line bg-white px-2 py-1 text-sm"
                  value={file.id}
                  onChange={(e) => onSelectFile(e.target.value)}
                  aria-label="Choose file"
                >
                  {files.map((f) => (
                    <option key={f.id} value={f.id}>{f.filename}</option>
                  ))}
                </select>
              )}
                  <Btn
                variant="ghost"
                onClick={() => setRotation((r) => (r + 270) % 360)}
                aria-label="Rotate left"
                title="Rotate left"
              >
                ↺
              </Btn>
              <Btn
                variant="ghost"
                onClick={() => setRotation((r) => (r + 90) % 360)}
                aria-label="Rotate right"
                title="Rotate right"
              >
                ↻
              </Btn>
              <Btn variant="ghost" onClick={handleDownload} title="Download">
                ↓
              </Btn>
              <Btn
                variant="ghost"
                onClick={() => setFullscreen((f) => !f)}
                aria-pressed={fullscreen}
                aria-label={fullscreen ? "Exit full screen" : "Full screen"}
                title={fullscreen ? "Exit full screen" : "Full screen"}
              >
                {fullscreen ? "Exit" : "Full"}
              </Btn>
              <Btn variant="ghost" onClick={onClose}>Close</Btn>
            </div>
          </div>

          {/* Page navigation bar */}
          <div className="flex items-center justify-center gap-2 text-sm text-slate-600 px-3 py-1.5 border-b border-line bg-white">
            <button
              className="rounded-md px-2 py-1 hover:bg-desk disabled:opacity-40"
              onClick={() => go(-1)}
              disabled={pageNo <= 1}
              aria-label="Previous page"
            >
              ‹ Prev
            </button>
            <span>Page {pageNo} of {numPages || "…"}</span>
            <button
              className="rounded-md px-2 py-1 hover:bg-desk disabled:opacity-40"
              onClick={() => go(1)}
              disabled={numPages > 0 && pageNo >= numPages}
              aria-label="Next page"
            >
              Next ›
            </button>
          </div>
        </div>

        {/* PDF rendering area */}
        <div ref={pageViewportRef} className="flex-1 min-w-0 min-h-0 overflow-auto p-2">
          <div
            ref={wrapRef}
            className="relative mx-auto rounded-lg border border-line bg-white shadow-md"
          >
            <canvas ref={canvasRef} className="block" />
            <canvas
              ref={drawCanvasRef}
              className={`absolute inset-0 z-10 block ${annotationMode !== null ? "" : "pointer-events-none"}`}
              style={{
                touchAction: annotationMode !== null ? "none" : "auto",
                cursor:
                  annotationMode === "pen"
                    ? "crosshair"
                    : annotationMode === "highlighter"
                      ? "crosshair"
                      : annotationMode === "eraser"
                        ? "crosshair"
                        : "default",
              }}
            />
            <div
              ref={textLayerRef}
              className="textLayer"
              onMouseUp={onTextMouseUp}
              style={{ pointerEvents: annotationMode !== null ? "none" : "auto" }}
            />
            {highlight.map((h, i) => (
              <span
                key={i}
                className="pdf-hl"
                style={{
                  left: h.left,
                  top: h.top,
                  width: h.width,
                  height: h.height,
                  backgroundColor: h.color,
                  borderBottom: h.underline ? `2px solid ${h.color.replace(/([0-9a-f]{2})$/, "$1ff")}` : "none",
                }}
              />
            ))}
            {loading && (
              <div className="absolute inset-0 flex items-center justify-center bg-white/70 text-sm text-slate-600">
                Loading PDF…
              </div>
            )}
          </div>
        </div>

        <p className="text-center text-xs text-slate-500 px-3 py-1">
          Click a word or drag across a sentence to highlight it, then choose Meaning. Use ← → to turn pages.
        </p>

        {/* Bottom annotation toolbar */}
        <div
          className={`flex flex-wrap items-center justify-center gap-2 p-3 border-t border-line bg-white ${annotationMode !== null ? "opacity-90" : "opacity-100"}`}
          role="toolbar"
          aria-label="Annotation tools"
        >
          <button
            type="button"
            onClick={() => setAnnotationMode(annotationMode === "pen" ? null : "pen")}
            aria-pressed={annotationMode === "pen"}
            aria-label="Pen"
            title="Pen"
            className={`rounded-full p-2 text-slate-600 hover:bg-desk ${annotationMode === "pen" ? "bg-accent text-white ring-2 ring-accent" : "bg-white"}`}
          >
            ✏️
          </button>
          <button
            type="button"
            onClick={() => setAnnotationMode(annotationMode === "highlighter" ? null : "highlighter")}
            aria-pressed={annotationMode === "highlighter"}
            aria-label="Highlighter"
            title="Highlighter"
            className={`rounded-full p-2 text-slate-600 hover:bg-desk ${annotationMode === "highlighter" ? "bg-accent text-white ring-2 ring-accent" : "bg-white"}`}
          >
            🖍️
          </button>
          <button
            type="button"
            onClick={() => setAnnotationMode(annotationMode === "eraser" ? null : "eraser")}
            aria-pressed={annotationMode === "eraser"}
            aria-label="Eraser"
            title="Eraser"
            className={`rounded-full p-2 text-slate-600 hover:bg-desk ${annotationMode === "eraser" ? "bg-amber-100 text-amber-900 ring-2 ring-amber-500" : "bg-white"}`}
          >
            🧽
          </button>
          {annotationMode === "highlighter" ? (
            <div className="flex items-center gap-1" role="group" aria-label="Highlighter colors">
              {HIGHLIGHTER_COLORS.map((color) => (
                <button
                  key={color.name}
                  type="button"
                  onClick={() => setHighlighterColor(color.value)}
                  aria-label={`${color.name} highlighter color`}
                  aria-pressed={highlighterColor === color.value}
                  title={`${color.name} highlighter color`}
                  className={`h-5 w-5 rounded-full border border-slate-300 ${highlighterColor === color.value ? "ring-2 ring-accent ring-offset-1" : ""}`}
                  style={{ backgroundColor: color.value }}
                />
              ))}
            </div>
          ) : (
            <div className="flex items-center gap-1">
              <span className="text-xs text-slate-500">Pen color</span>
              <input
                type="color"
                value={drawColor}
                onChange={(e) => setDrawColor(e.target.value)}
                aria-label="Pen color"
                className="h-6 w-6 rounded-full border-0 bg-transparent cursor-pointer p-0"
              />
            </div>
          )}
          <button
            type="button"
            onClick={clearDrawings}
            aria-label="Clear all drawings"
            title="Clear all drawings"
            className="rounded-full p-2 text-slate-600 hover:bg-red-50 hover:text-red-700 bg-white"
          >
            🗑️
          </button>
        </div>
      </div>
      {sel && !meaning && (
        <div
          className="fixed z-50 flex flex-col max-w-[min(24rem,90vw)] gap-1.5 rounded-md border border-line bg-white px-2.5 py-1.5 shadow-lg"
          style={{ left: sel.anchor.left, top: sel.anchor.top }}
        >
          <div className="flex items-center justify-between gap-2">
            <span className="truncate text-xs text-slate-600">“{sel.text}”</span>
            <button className="px-1 text-slate-400 hover:text-slate-700" onClick={clearSelection} aria-label="Clear selection">
              ✕
            </button>
          </div>
          <div className="flex items-center justify-between gap-2">
            <Btn variant="ghost" onClick={() => { setMeaningLang("hindi"); void askMeaning(); }}>Meaning (हिंदी)</Btn>
            <Btn variant="ghost" onClick={() => { setMeaningLang("english"); void askMeaning(); }}>Meaning (English)</Btn>
          </div>
        </div>
      )}

      {notice && (
        <div
          className="fixed z-50 flex max-w-[min(24rem,90vw)] items-center gap-2 rounded-md border border-line bg-white px-2.5 py-1.5 shadow-lg"
          style={{
            left: sel ? sel.anchor.left : "50%",
            top: sel ? sel.anchor.top - 34 : "24vh",
            transform: sel ? undefined : "translateX(-50%)",
          }}
        >
          <span className={`text-xs font-medium ${notice.kind === "ok" ? "text-accent-deep" : "text-red-700"}`}>{notice.text}</span>
          <button className="px-1 text-slate-400 hover:text-slate-700" onClick={() => setNotice(null)} aria-label="Close notice">✕</button>
        </div>
      )}

      {meaning && (
        <div
          className="fixed z-50 flex max-w-[min(24rem,90vw)] flex-col gap-2 rounded-md border border-line bg-white p-3 text-sm shadow-sm"
          style={{
            left: sel ? sel.anchor.left : "50%",
            top: sel ? sel.anchor.top + (sel.anchor.height || 0) + 6 : "24vh",
            transform: sel ? undefined : "translateX(-50%)",
          }}
        >
          <div className="flex items-start justify-between gap-2">
            <p className="font-medium">“{meaning.text}”</p>
            <button className="text-slate-400 hover:text-slate-700" onClick={() => setMeaning(null)} aria-label="Close meaning">
              ✕
            </button>
          </div>
          {meaning.loading ? (
            <Busy label="Looking it up…" />
          ) : meaning.error ? (
            <ErrorNote message={meaning.error} />
          ) : (
            <>
              <p className="mt-1 whitespace-pre-wrap text-slate-700">{meaning.result}</p>
              <div className="mt-2.5 flex flex-wrap items-center gap-2">
                <Btn
                  variant="ghost"
                  className="text-xs px-2 py-1"
                  disabled={!passageId}
                  onClick={() => void saveToDictionary()}
                  title={!passageId ? "Chapter not available" : undefined}
                >
                  Add to chapter's personal dictionary
                </Btn>
              </div>
            </>
          )}
        </div>
      )}
    </div>
  );
}
