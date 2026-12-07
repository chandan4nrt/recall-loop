"use client";
/** Browser speech: read aloud at normal or slow speed (with word highlighting) and dictation. Nothing is sent to our server. */
import { useCallback, useEffect, useRef, useState } from "react";

export const NORMAL_RATE = 1;
export const SLOW_RATE = 0.55;
const VOICE_KEY = "rl_voice";

export const canSpeak = () => typeof window !== "undefined" && "speechSynthesis" in window;

export function useSpeaker() {
  const [voices, setVoices] = useState<SpeechSynthesisVoice[]>([]);
  const [voiceURI, setVoiceURIState] = useState("");
  const [speaking, setSpeaking] = useState(false);
  const alive = useRef(true);

  useEffect(() => {
    alive.current = true;
    if (!canSpeak()) return;
    const load = () => setVoices(window.speechSynthesis.getVoices());
    load();
    window.speechSynthesis.addEventListener("voiceschanged", load);
    try {
      setVoiceURIState(localStorage.getItem(VOICE_KEY) ?? "");
    } catch {
      /* storage unavailable */
    }
    return () => {
      alive.current = false;
      window.speechSynthesis.removeEventListener("voiceschanged", load);
      window.speechSynthesis.cancel();
    };
  }, []);

  const setVoiceURI = useCallback((v: string) => {
    setVoiceURIState(v);
    try {
      localStorage.setItem(VOICE_KEY, v);
    } catch {
      /* ignore */
    }
  }, []);

  const stop = useCallback(() => {
    if (canSpeak()) window.speechSynthesis.cancel();
    setSpeaking(false);
  }, []);

  /** Speak `text`. `onWord` receives the character range being spoken so the page can highlight it. */
  const say = useCallback(
    (text: string, rate: number = NORMAL_RATE, onWord?: (start: number, end: number) => void, onEnd?: () => void) => {
      if (!canSpeak() || !text.trim()) return;
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.rate = rate;
      const v = voices.find((x) => x.voiceURI === voiceURI);
      if (v) {
        u.voice = v;
        u.lang = v.lang;
      }
      u.onboundary = (e) => {
        if (e.name && e.name !== "word") return;
        const len = e.charLength || (text.slice(e.charIndex).match(/^\S+/)?.[0].length ?? 0);
        onWord?.(e.charIndex, e.charIndex + len);
      };
      u.onend = () => {
        if (alive.current) setSpeaking(false);
        onEnd?.();
      };
      u.onerror = () => {
        if (alive.current) setSpeaking(false);
        onEnd?.();
      };
      setSpeaking(true);
      window.speechSynthesis.speak(u);
    },
    [voices, voiceURI],
  );

  return { voices, voiceURI, setVoiceURI, say, stop, speaking, supported: canSpeak() };
}

type RecognitionCtor = new () => {
  lang: string;
  interimResults: boolean;
  continuous: boolean;
  start: () => void;
  stop: () => void;
  onresult: ((e: { resultIndex: number; results: ArrayLike<{ isFinal: boolean; 0: { transcript: string } }> }) => void) | null;
  onend: (() => void) | null;
  onerror: ((e: { error: string }) => void) | null;
};

export const recognitionCtor = (): RecognitionCtor | null => {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { SpeechRecognition?: RecognitionCtor; webkitSpeechRecognition?: RecognitionCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition ?? null;
};
