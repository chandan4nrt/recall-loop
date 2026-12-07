"use client";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/client";
import { recognitionCtor } from "@/lib/speech";
import { Btn, ErrorNote, inputCls } from "./ui";

export type AnswerMode = "typed" | "spoken" | "paper";

/** Downsizes a photo so it uploads quickly and stays under the size limit. */
async function shrink(file: File, max = 1400): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((res, rej) => {
      const i = new Image();
      i.onload = () => res(i);
      i.onerror = () => rej(new Error("That file is not an image."));
      i.src = url;
    });
    const scale = Math.min(1, max / Math.max(img.width, img.height));
    const c = document.createElement("canvas");
    c.width = Math.round(img.width * scale);
    c.height = Math.round(img.height * scale);
    c.getContext("2d")!.drawImage(img, 0, 0, c.width, c.height);
    return c.toDataURL("image/jpeg", 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** Three ways to answer: type, speak (dictation), or write on paper and photograph it. Every route ends as editable text. */
export default function AnswerBox({ value, onChange, onModeChange, disabled, rows = 5, label = "Your answer" }: { value: string; onChange: (v: string) => void; onModeChange?: (m: AnswerMode) => void; disabled?: boolean; rows?: number; label?: string }) {
  const [tab, setTab] = useState<AnswerMode>("typed");
  const [listening, setListening] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [note, setNote] = useState<string | null>(null);
  const recRef = useRef<ReturnType<NonNullable<ReturnType<typeof recognitionCtor>> extends never ? never : () => unknown> | null>(null);
  const valueRef = useRef(value);
  valueRef.current = value;
  const baseRef = useRef("");
  const Ctor = typeof window !== "undefined" ? recognitionCtor() : null;

  useEffect(() => () => (recRef.current as { stop?: () => void } | null)?.stop?.(), []);

  function choose(m: AnswerMode) {
    setTab(m);
    setError(null);
    setNote(null);
  }

  function toggleListen() {
    setError(null);
    const rec = recRef.current as { stop: () => void } | null;
    if (listening && rec) {
      rec.stop();
      return;
    }
    if (!Ctor) return;
    const r = new Ctor();
    r.lang = navigator.language || "en-IN";
    r.interimResults = true;
    r.continuous = true;
    baseRef.current = valueRef.current ? valueRef.current.trimEnd() + " " : "";
    r.onresult = (e) => {
      let text = "";
      for (let i = 0; i < e.results.length; i++) text += e.results[i][0].transcript;
      onChange(baseRef.current + text);
      onModeChange?.("spoken");
    };
    r.onend = () => setListening(false);
    r.onerror = (e) => {
      setListening(false);
      setError(e.error === "not-allowed" ? "Microphone access was blocked. Allow it in your browser, or type your answer." : `Speech input stopped (${e.error}). You can type instead.`);
    };
    recRef.current = r as never;
    r.start();
    setListening(true);
  }

  async function onPhoto(file?: File) {
    if (!file) return;
    setBusy(true);
    setError(null);
    setNote(null);
    try {
      const imageDataUrl = await shrink(file);
      const r = await post<{ text: string; unclear: string[] }>("/api/transcribe", { imageDataUrl });
      onChange(r.text);
      onModeChange?.("paper");
      setNote(r.unclear.length ? `Check these words, they were hard to read: ${r.unclear.join(", ")}.` : "Read your handwriting. Check the text and fix any mistakes before you submit.");
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div>
      <div role="tablist" aria-label="How do you want to answer?" className="mb-2 flex gap-1.5 text-sm">
        {([["typed", "Type"], ["spoken", "Speak"], ["paper", "Paper and pen"]] as const).map(([m, l]) => (
          <button key={m} role="tab" aria-selected={tab === m} type="button" disabled={disabled} onClick={() => choose(m)} className={`rounded-md border px-3 py-1.5 ${tab === m ? "border-accent bg-accent-soft text-accent-deep" : "border-line bg-white"}`}>
            {l}
          </button>
        ))}
      </div>

      {tab === "spoken" && (
        <div className="mb-2 text-sm">
          {Ctor ? (
            <>
              <Btn type="button" variant={listening ? "danger" : "primary"} onClick={toggleListen} disabled={disabled}>
                {listening ? "Stop listening" : "Start speaking"}
              </Btn>
              <span className="ml-3 text-slate-600">Your words appear below. Edit them if needed. In Chrome the audio is processed by Google.</span>
            </>
          ) : (
            <p className="text-slate-600">Speech input is not available in this browser. Try Chrome or Edge, or type your answer.</p>
          )}
        </div>
      )}
      {tab === "paper" && (
        <div className="mb-2 text-sm">
          <label className="inline-block">
            <span className="mb-1 block text-slate-600">Write your answer on paper, then take a clear photo. The photo is read and thrown away; only the text is kept.</span>
            <input type="file" accept="image/*" capture="environment" disabled={disabled || busy} onChange={(e) => onPhoto(e.target.files?.[0])} />
          </label>
          {busy && <p role="status" className="mt-1 text-slate-600">Reading your handwriting…</p>}
        </div>
      )}

      <textarea className={inputCls} rows={rows} value={value} aria-label={label} disabled={disabled} onChange={(e) => onChange(e.target.value)} />
      {note && <p className="mt-1 text-sm text-amber-900">{note}</p>}
      <div className="mt-1">
        <ErrorNote message={error} />
      </div>
    </div>
  );
}
