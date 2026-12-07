"use client";
import { useState } from "react";
import { post } from "@/lib/client";
import { Btn, ErrorNote, inputCls } from "./ui";

const toSec = (s: string): number | undefined => {
  if (!s.trim()) return undefined;
  const parts = s.trim().split(":").map(Number);
  if (parts.some((n) => !Number.isFinite(n) || n < 0)) return NaN;
  return parts.reduce((a, n) => a * 60 + n, 0);
};

/** Add a video or web link with a text solution. The app stores the link only. */
export default function ResourceForm({ passageId, paragraphId, tags, onAdded }: { passageId: string; paragraphId?: string; tags: string[]; onAdded: (status: string) => void }) {
  const [title, setTitle] = useState("");
  const [url, setUrl] = useState("");
  const [tag, setTag] = useState("");
  const [from, setFrom] = useState("");
  const [to, setTo] = useState("");
  const [solution, setSolution] = useState("");
  const [busy, setBusy] = useState<"add" | "draft" | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function draft() {
    setBusy("draft");
    setError(null);
    try {
      const r = await post<{ solution: string }>("/api/resources/draft", { passageId, paragraphId, topic: title || tag || "this topic" });
      setSolution(r.solution);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  async function add() {
    setBusy("add");
    setError(null);
    try {
      const startSec = toSec(from), endSec = toSec(to);
      if (Number.isNaN(startSec) || Number.isNaN(endSec)) throw new Error("Write times like 3:20.");
      const r = await post<{ status: string }>("/api/resources", { passageId, tag: tag || undefined, url, title, startSec, endSec, textSolution: solution });
      setTitle(""); setUrl(""); setFrom(""); setTo(""); setSolution("");
      onAdded(r.status);
    } catch (e) {
      setError((e as Error).message);
    } finally {
      setBusy(null);
    }
  }

  return (
    <div className="space-y-2 rounded-md border border-line bg-desk p-3 text-sm">
      <div className="grid gap-2 sm:grid-cols-2">
        <input className={inputCls} placeholder="Video title" value={title} onChange={(e) => setTitle(e.target.value)} aria-label="Video title" />
        <input className={inputCls} placeholder="https:// link" value={url} onChange={(e) => setUrl(e.target.value)} aria-label="Link" />
        <select className={inputCls} value={tag} onChange={(e) => setTag(e.target.value)} aria-label="Topic">
          <option value="">Whole passage</option>
          {tags.map((t) => (
            <option key={t} value={t}>{t}</option>
          ))}
        </select>
        <div className="flex gap-2">
          <input className={inputCls} placeholder="From 3:20" value={from} onChange={(e) => setFrom(e.target.value)} aria-label="Start time" />
          <input className={inputCls} placeholder="To 5:10" value={to} onChange={(e) => setTo(e.target.value)} aria-label="End time" />
        </div>
      </div>
      <textarea className={inputCls} rows={4} placeholder="Text solution: write the steps in words (at least 20 characters)" value={solution} onChange={(e) => setSolution(e.target.value)} aria-label="Text solution" />
      <ErrorNote message={error} />
      <div className="flex gap-2">
        <Btn onClick={add} disabled={busy !== null || title.trim().length < 2 || !url.trim() || solution.trim().length < 20}>{busy === "add" ? "Adding…" : "Add link"}</Btn>
        <Btn variant="ghost" onClick={draft} disabled={busy !== null}>{busy === "draft" ? "Drafting…" : "Draft solution from the passage"}</Btn>
      </div>
    </div>
  );
}
