"use client";
import { NORMAL_RATE, SLOW_RATE, useSpeaker } from "@/lib/speech";

/** Listen at normal or slow speed, like a dictionary's pronunciation buttons. */
export function PronounceButtons({ text, onWord, onEnd, compact = false }: { text: string; onWord?: (s: number, e: number) => void; onEnd?: () => void; compact?: boolean }) {
  const sp = useSpeaker();
  if (!sp.supported) return null;
  const cls = `rounded-md border border-line bg-white ${compact ? "px-2 py-0.5 text-xs" : "px-3 py-1.5 text-sm"} hover:bg-desk disabled:opacity-50`;
  return (
    <span className="inline-flex items-center gap-1.5">
      <button type="button" className={cls} onClick={() => (sp.speaking ? sp.stop() : sp.say(text, NORMAL_RATE, onWord, onEnd))} aria-label={`Listen to ${compact ? text : "this text"}`}>
        {sp.speaking ? "Stop" : "Listen"}
      </button>
      <button type="button" className={cls} onClick={() => sp.say(text, SLOW_RATE, onWord, onEnd)} aria-label="Listen slowly">
        Slow
      </button>
    </span>
  );
}

/** Lets the student choose which installed voice reads aloud (for example an Indian English or Hindi voice). */
export function VoicePicker() {
  const sp = useSpeaker();
  if (!sp.supported || sp.voices.length === 0) return null;
  return (
    <label className="flex items-center gap-2 text-sm">
      Voice
      <select className="max-w-[16rem] rounded-md border border-line bg-white px-2 py-1" value={sp.voiceURI} onChange={(e) => sp.setVoiceURI(e.target.value)}>
        <option value="">Browser default</option>
        {sp.voices.map((v) => (
          <option key={v.voiceURI} value={v.voiceURI}>
            {v.name} ({v.lang})
          </option>
        ))}
      </select>
    </label>
  );
}
