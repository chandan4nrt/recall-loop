"use client";
import { useEffect, useRef } from "react";
import { Btn } from "./ui";

export default function RichText({ value, onChange, minHeight = "16rem", height }: { value: string; onChange: (html: string) => void; minHeight?: string; height?: string }) {
  const ref = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (el.innerHTML !== value) el.innerHTML = value || "";
  }, [value]);

  function run(name: string, valueArg?: string) {
    const el = ref.current;
    if (!el) return;
    el.focus();
    document.execCommand("styleWithCSS", false, "false");
    document.execCommand(name, false, valueArg);
    onChange(el.innerHTML);
  }

  function align(valueArg: "left" | "center" | "right" | "justify") {
    const map = { left: "justifyLeft", center: "justifyCenter", right: "justifyRight", justify: "justifyFull" } as const;
    run(map[valueArg]);
  }

  function fontSize(delta: 1 | -1) {
    const el = ref.current;
    if (!el) return;
    el.focus();
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (!el.contains(range.commonAncestorContainer)) return;
    const node = range.startContainer.nodeType === Node.ELEMENT_NODE
      ? (range.startContainer as Element)
      : range.startContainer.parentElement;
    const current = parseFloat(window.getComputedStyle(node ?? el).fontSize || "15");
    const next = Math.max(12, Math.min(48, current + delta * 2));
    if (range.collapsed) {
      document.execCommand("fontSize", false, "7");
      el.querySelectorAll("font[size='7']").forEach((f) => {
        const span = document.createElement("span");
        span.style.fontSize = `${next}px`;
        span.innerHTML = f.innerHTML;
        f.replaceWith(span);
      });
    } else {
      const span = document.createElement("span");
      span.style.fontSize = `${next}px`;
      try {
        range.surroundContents(span);
      } catch {
        document.execCommand("fontSize", false, "7");
        el.querySelectorAll("font[size='7']").forEach((f) => {
          const s = document.createElement("span");
          s.style.fontSize = `${next}px`;
          s.innerHTML = f.innerHTML;
          f.replaceWith(s);
        });
      }
      sel.removeAllRanges();
      const nextRange = document.createRange();
      nextRange.selectNodeContents(span);
      sel.addRange(nextRange);
    }
    onChange(el.innerHTML);
  }

  const textColors = [
    { color: "#111827", label: "Black" },
    { color: "#dc2626", label: "Red" },
    { color: "#2563eb", label: "Blue" },
    { color: "#16a34a", label: "Green" },
    { color: "#9333ea", label: "Purple" },
  ];
  const highlights = [
    { color: "#fef08a", label: "Yellow highlight" },
    { color: "#bbf7d0", label: "Green highlight" },
    { color: "#bfdbfe", label: "Blue highlight" },
    { color: "#fecaca", label: "Pink highlight" },
    { color: "transparent", label: "No highlight" },
  ];

  return (
    <div className="rounded-md border border-line bg-white">
      <div className="flex flex-wrap items-center gap-1 border-b border-line p-2 text-xs">
        <Btn type="button" variant="ghost" className="px-2 py-1" onMouseDown={(e) => e.preventDefault()} onClick={() => run("bold")}><strong>B</strong></Btn>
        <Btn type="button" variant="ghost" className="px-2 py-1" onMouseDown={(e) => e.preventDefault()} onClick={() => run("italic")}><em>I</em></Btn>
        <Btn type="button" variant="ghost" className="px-2 py-1" onMouseDown={(e) => e.preventDefault()} onClick={() => run("underline")}><span className="underline">U</span></Btn>
        <Btn type="button" variant="ghost" className="px-2 py-1" onMouseDown={(e) => e.preventDefault()} onClick={() => run("insertUnorderedList")}>Bullets</Btn>
        <Btn type="button" variant="ghost" className="px-2 py-1" onMouseDown={(e) => e.preventDefault()} onClick={() => run("insertOrderedList")}>Numbered</Btn>
        <Btn type="button" variant="ghost" className="px-2 py-1" onMouseDown={(e) => e.preventDefault()} onClick={() => run("formatBlock", "<h3>")}>Heading</Btn>
        <Btn type="button" variant="ghost" className="px-2 py-1" onMouseDown={(e) => e.preventDefault()} onClick={() => run("formatBlock", "<p>")}>Paragraph</Btn>
        <span className="mx-1 self-center text-slate-300">|</span>
        <Btn type="button" variant="ghost" className="px-2 py-1" onMouseDown={(e) => e.preventDefault()} onClick={() => fontSize(-1)}>A-</Btn>
        <Btn type="button" variant="ghost" className="px-2 py-1" onMouseDown={(e) => e.preventDefault()} onClick={() => fontSize(1)}>A+</Btn>
        <span className="mx-1 self-center text-slate-300">|</span>
        <span className="ml-1 self-center text-[11px] text-slate-500">Text</span>
        {textColors.map((c) => (
          <button key={c.color} type="button" title={c.label} aria-label={c.label} className="h-6 w-6 rounded border border-line text-sm font-semibold" style={{ color: c.color }} onMouseDown={(e) => e.preventDefault()} onClick={() => run("foreColor", c.color)}>A</button>
        ))}
        <span className="ml-1 self-center text-[11px] text-slate-500">Highlight</span>
        {highlights.map((c) => (
          <button key={c.label} type="button" title={c.label} aria-label={c.label} className="h-6 w-6 rounded border border-line" style={{ backgroundColor: c.color === "transparent" ? "#ffffff" : c.color }} onMouseDown={(e) => e.preventDefault()} onClick={() => run("hiliteColor", c.color)}>
            {c.color === "transparent" ? <span className="text-[10px] text-slate-500">x</span> : null}
          </button>
        ))}
        <span className="mx-1 self-center text-slate-300">|</span>
        <Btn type="button" variant="ghost" className="px-2 py-1" onMouseDown={(e) => e.preventDefault()} onClick={() => align("left")}>Left</Btn>
        <Btn type="button" variant="ghost" className="px-2 py-1" onMouseDown={(e) => e.preventDefault()} onClick={() => align("center")}>Center</Btn>
        <Btn type="button" variant="ghost" className="px-2 py-1" onMouseDown={(e) => e.preventDefault()} onClick={() => align("right")}>Right</Btn>
        <Btn type="button" variant="ghost" className="px-2 py-1" onMouseDown={(e) => e.preventDefault()} onClick={() => align("justify")}>Justify</Btn>
        <Btn type="button" variant="ghost" className="px-2 py-1" onMouseDown={(e) => e.preventDefault()} onClick={() => run("removeFormat")}>Clear format</Btn>
      </div>
      <div
        ref={ref}
        contentEditable
        suppressContentEditableWarning
        className="max-w-none overflow-y-auto px-3 py-2 text-[15px] leading-7 text-ink outline-none [&_h3]:text-lg [&_h3]:font-semibold [&_ol]:list-decimal [&_ol]:pl-6 [&_p]:mb-3 [&_ul]:list-disc [&_ul]:pl-6"
        style={{ minHeight, height, textAlign: "left" }}
        onInput={() => onChange(ref.current?.innerHTML ?? "")}
        onBlur={() => onChange(ref.current?.innerHTML ?? "")}
      />
    </div>
  );
}
