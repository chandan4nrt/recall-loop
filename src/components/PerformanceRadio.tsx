"use client";
import { useEffect, useMemo, useRef, useState } from "react";
import { Btn, Card, Pill } from "./ui";

type Passage = { id: string; chapterTitle: string; subject: string; currentCycle: number; dueCount: number; blindSpots: number; effective: number | null; latest: { composite: number; gli: number; ddts: number; clbsState: string } | null };
type Upcoming = { id: string; title: string; dueAt: string; status: string; chapterTitle: string; subject: string };

type Lang = "en" | "hi" | "bho";
type ChannelId = "student" | "events" | "practice" | "study";

const STATIONS: { id: Lang; label: string; tag: string }[] = [
  { id: "en", label: "English", tag: "ENG FM" },
  { id: "hi", label: "Hindi", tag: "हिंदी FM" },
  { id: "bho", label: "Bhojpuri", tag: "भोजपुरी FM" },
];

const CHANNELS: { id: ChannelId; label: string; frequency: string }[] = [
  { id: "student", label: "Student", frequency: "88.1" },
  { id: "events", label: "Upcoming events", frequency: "92.4" },
  { id: "practice", label: "Practice desk", frequency: "96.8" },
  { id: "study", label: "Study FM", frequency: "101.2" },
];

const CHANNEL_CHANGE_ADS = [
  "Ye rha bsnl chowka connecting India",
  "Bandar chaap kaala daant manjan daant chamke hardam",
  "Pepsi Yeh Dil Maange More",
  "Kuch Khaas hai zindagi meain cadbury",
];

const QUOTE_LABELS: Record<Lang, string> = {
  en: "Learning thought",
  hi: "सीखने की बात",
  bho: "पढ़ाई की बात",
};

const MOTIVATION_QUOTES: Record<Lang, string[]> = {
  en: [
    "Small steps every day make big goals possible.",
    "Your future is built by what you understand today.",
    "Mistakes are proof that you are learning.",
    "Focus on one concept at a time; mastery follows.",
    "Discipline today becomes confidence tomorrow.",
    "Every revision makes the next answer stronger.",
  ],
  hi: [
    "रोज़ थोड़ा सीखना बड़े लक्ष्य को संभव बनाता है।",
    "आपका भविष्य आज की समझ से बनता है।",
    "गलती सीखने का संकेत है, असफलता नहीं।",
    "एक समय में एक विषय पर ध्यान दें; महारत बाद में आएगी।",
    "आज का अनुशासन कल का आत्मविश्वास है।",
    "हर बार दोहराने से अगला उत्तर मज़बूत होता है।",
  ],
  bho: [
    "रोज़ थोड़ीक पढ़ाई कइले से बड़े लक्ष्य पूरा हो जाइ।",
    "तोहार भविष्य आज के समझ से बनतो है।",
    "भूल सीख के संकेत ba, हार ना।",
    "एक बेर एक बात पढ़ी, धीरे-धीरे महारत आई जाइ।",
    "आज के मेहनत कल के विश्वास बन जाइ।",
    "हर बार दोहराइले से अगला जवाब मज़बूत हो जाइ।",
  ],
};

function withMotivation(lines: string[], lang: Lang): string[] {
  const quotes = MOTIVATION_QUOTES[lang];
  const out: string[] = [];
  lines.forEach((line, i) => {
    out.push(line);
    if (i < lines.length - 1 && i % 2 === 0) {
      out.push(`${QUOTE_LABELS[lang]}: ${quotes[(i / 2) % quotes.length]}`);
    }
  });
  if (out.length === 1) out.push(`${QUOTE_LABELS[lang]}: ${quotes[0]}`);
  return out;
}

function speakLang(lang: Lang) {
  if (lang === "hi") return "hi-IN";
  if (lang === "bho") return "hi-IN";
  return "en-IN";
}

function fmtDate(iso: string, lang: Lang) {
  const d = new Date(iso);
  return d.toLocaleDateString(lang === "en" ? "en-IN" : "hi-IN", { day: "numeric", month: "short" });
}

function buildLines(passages: Passage[], upcoming: Upcoming[], lang: Lang): string[] {
  const scored = passages.filter((p) => p.latest);
  const avg = scored.length ? Math.round(scored.reduce((s, p) => s + (p.effective ?? p.latest!.composite), 0) / scored.length) : null;
  const due = passages.reduce((s, p) => s + p.dueCount, 0);
  const weak = [...scored].sort((a, b) => (a.effective ?? a.latest!.composite) - (b.effective ?? b.latest!.composite))[0];
  const strong = [...scored].sort((a, b) => (b.effective ?? b.latest!.composite) - (a.effective ?? a.latest!.composite))[0];
  const next = upcoming[0];

  const lines: string[] = [];
  if (lang === "en") {
    lines.push("Hello listeners, this is Study Radio, bringing you your learning scorecard.");
    if (avg === null) lines.push("No scores yet. Answer a few questions and the scoreboard will come alive.");
    else lines.push(`Overall performance stands at ${avg} out of 100 across ${scored.length} chapter${scored.length === 1 ? "" : "s"}.`);
    if (strong) lines.push(`Top form right now: ${strong.chapterTitle} at ${Math.round(strong.effective ?? strong.latest!.composite)}.`);
    if (weak && weak.id !== strong?.id) lines.push(`Needs attention: ${weak.chapterTitle} at ${Math.round(weak.effective ?? weak.latest!.composite)}. A quick revision will lift it.`);
    lines.push(due > 0 ? `You have ${due} question${due === 1 ? "" : "s"} due for practice. Keep the momentum going.` : "No practice questions due right now. Good time to revise or attempt a quiz.");
    if (next) lines.push(`Upcoming test: ${next.title} for ${next.chapterTitle}, due ${fmtDate(next.dueAt, lang)}. Be ready.`);
    else lines.push("No upcoming tests scheduled. Stay sharp and keep practicing.");
    lines.push("That's the update. Back to studying, champion.");
  } else if (lang === "hi") {
    lines.push("Namaste shrotaon, yeh hai Study Radio, aapka learning scorecard.");
    if (avg === null) lines.push("Abhi tak koi score nahi hai. Kuch sawaal ke jawab dijiye, phir scoreboard chalega.");
    else lines.push(`Kul performance ${avg} out of 100 hai, ${scored.length} adhyay mein.`);
    if (strong) lines.push(`Sabse achha pradarshan: ${strong.chapterTitle}, score ${Math.round(strong.effective ?? strong.latest!.composite)}.`);
    if (weak && weak.id !== strong?.id) lines.push(`Dhyan dene ki zarurat: ${weak.chapterTitle}, score ${Math.round(weak.effective ?? weak.latest!.composite)}. Thoda revision madad karega.`);
    lines.push(due > 0 ? `Aapke ${due} practice sawaal due hain. Lagan banaye rakhiye.` : "Abhi koi practice sawaal due nahi hai. Revision ya quiz ka achha samay hai.");
    if (next) lines.push(`Aane wali test: ${next.title}, ${next.chapterTitle} ke liye, ${fmtDate(next.dueAt, lang)} tak. Taiyar rahiye.`);
    else lines.push("Koi test schedule nahi hai. Practice jaari rakhiye.");
    lines.push("Yahi tha aaj ka update. Padhai jaari rakhiye.");
  } else {
    lines.push("Pranam shrota log, ee Study Radio ba, tohara padhai ke scorecard.");
    if (avg === null) lines.push("Abhi tak koi score naikhe. Kuch sawaal ke jawab dee, tab scoreboard chale.");
    else lines.push(`Kul performance ${avg} out of 100 ba, ${scored.length} adhyay mein.`);
    if (strong) lines.push(`Sabse badhiya: ${strong.chapterTitle}, score ${Math.round(strong.effective ?? strong.latest!.composite)}.`);
    if (weak && weak.id !== strong?.id) lines.push(`Dhyan deke ke ba: ${weak.chapterTitle}, score ${Math.round(weak.effective ?? weak.latest!.composite)}. Thoda revision kari.`);
    lines.push(due > 0 ? `Tohar ${due} practice sawaal due ba. Lage rahi.` : "Abhi koi practice sawaal due naikhe. Revision ya quiz ke badhiya time ba.");
    if (next) lines.push(`Aave wala test: ${next.title}, ${next.chapterTitle} khatir, ${fmtDate(next.dueAt, lang)} tak. Taiyar rahi.`);
    else lines.push("Koi test schedule naikhe. Practice chalu rakhi.");
    lines.push("Ee raha aaj ke update. Padhai karat rahi, shabash.");
  }
  return lines;
}

function buildChannelLines(passages: Passage[], upcoming: Upcoming[], lang: Lang, channel: ChannelId): string[] {
  if (channel === "study") return buildLines(passages, upcoming, lang);

  const scored = passages.filter((p) => p.latest);
  const avg = scored.length
    ? Math.round(scored.reduce((sum, p) => sum + (p.effective ?? p.latest!.composite), 0) / scored.length)
    : null;
  const due = passages.reduce((sum, p) => sum + p.dueCount, 0);
  const weak = [...scored].sort((a, b) => (a.effective ?? a.latest!.composite) - (b.effective ?? b.latest!.composite))[0];

  if (channel === "student") {
    if (avg === null) {
      return [lang === "en" ? "Student frequency. Complete a few questions to hear your learning score." : lang === "hi" ? "Student frequency. Kuch sawaalon ke jawab dijiye aur apna learning score jaaniye." : "Student frequency. Kuch sawaal ke jawab dee aur aapan learning score jaani."];
    }
    return [
      lang === "en"
        ? `Student frequency. Your average performance is ${avg} out of 100 across ${scored.length} chapters.`
        : lang === "hi"
          ? `Student frequency. ${scored.length} adhyay mein aapka ausat score ${avg} out of 100 hai.`
          : `Student frequency. ${scored.length} adhyay mein tohar ausat score ${avg} out of 100 ba.`,
      ...(weak
        ? [lang === "en" ? `Your next growth opportunity is ${weak.chapterTitle}, currently at ${Math.round(weak.effective ?? weak.latest!.composite)}.` : lang === "hi" ? `Agla sudhaar ${weak.chapterTitle} mein ho sakta hai, score ${Math.round(weak.effective ?? weak.latest!.composite)}.` : `Agla sudhaar ${weak.chapterTitle} mein ho sakela, score ${Math.round(weak.effective ?? weak.latest!.composite)}.`]
        : []),
    ];
  }

  if (channel === "events") {
    return upcoming.length
      ? upcoming.map((event) => lang === "en"
        ? `Upcoming event: ${event.title} for ${event.chapterTitle}, due ${fmtDate(event.dueAt, lang)}.`
        : lang === "hi"
          ? `Aane wala event: ${event.title}, ${event.chapterTitle} ke liye, ${fmtDate(event.dueAt, lang)} tak.`
          : `Aave wala event: ${event.title}, ${event.chapterTitle} khatir, ${fmtDate(event.dueAt, lang)} tak.`)
      : [lang === "en" ? "No upcoming events are scheduled. Keep practicing and check back soon." : lang === "hi" ? "Abhi koi aane wala event schedule nahi hai. Practice jaari rakhiye." : "Abhi koi aave wala event schedule naikhe. Practice chalu rakhi."];
  }

  return [
    lang === "en"
      ? due > 0 ? `Practice desk. You have ${due} question${due === 1 ? "" : "s"} ready for practice.` : "Practice desk. No questions are due right now. A quick revision is a great next step."
      : lang === "hi"
        ? due > 0 ? `Practice desk. Aapke ${due} sawaal practice ke liye taiyar hain.` : "Practice desk. Abhi koi sawaal due nahi hai. Thoda revision karna achha rahega."
        : due > 0 ? `Practice desk. Tohar ${due} sawaal practice khatir taiyar ba.` : "Practice desk. Abhi koi sawaal due naikhe. Thoda revision kari.",
  ];
}

export default function PerformanceRadio({ passages, upcoming }: { passages: Passage[]; upcoming: Upcoming[] }) {
  const [lang, setLang] = useState<Lang>("en");
  const [onAir, setOnAir] = useState(false);
  const [idx, setIdx] = useState(0);
  const [channel, setChannel] = useState<ChannelId>("student");
  const [volume, setVolume] = useState(65);
  const [adAnnouncement, setAdAnnouncement] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const lines = useMemo(() => withMotivation(buildChannelLines(passages, upcoming, lang, channel), lang), [passages, upcoming, lang, channel]);

  useEffect(() => { setIdx(0); }, [lang, channel, passages.length, upcoming.length]);

  useEffect(() => {
    if (!onAir) return;
    const text = adAnnouncement ?? lines[idx % lines.length];
    const canSpeak = typeof window !== "undefined" && "speechSynthesis" in window;
    if (canSpeak) {
      window.speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = speakLang(lang);
      u.rate = 0.95;
      u.volume = volume / 100;
      u.onend = () => {
        if (adAnnouncement) setAdAnnouncement(null);
        else timer.current = globalThis.setTimeout(() => setIdx((i) => (i + 1) % lines.length), 600);
      };
      window.speechSynthesis.speak(u);
    } else {
      timer.current = globalThis.setTimeout(() => {
        if (adAnnouncement) setAdAnnouncement(null);
        else setIdx((i) => (i + 1) % lines.length);
      }, 4000);
    }
    return () => {
      if (timer.current) globalThis.clearTimeout(timer.current);
      if (canSpeak) window.speechSynthesis.cancel();
    };
  }, [onAir, idx, lines, lang, volume, adAnnouncement]);

  function toggle() {
    if (onAir) {
      setOnAir(false);
      if (typeof window !== "undefined" && "speechSynthesis" in window) window.speechSynthesis.cancel();
    } else {
      setIdx(0);
      setOnAir(true);
    }
  }

  function changeChannel(nextChannel: ChannelId) {
    if (nextChannel === channel) return;
    setChannel(nextChannel);
    setIdx(0);
    setAdAnnouncement(CHANNEL_CHANGE_ADS[Math.floor(Math.random() * CHANNEL_CHANGE_ADS.length)]);
  }

  function changeVolume(amount: number) {
    setVolume((currentVolume) => Math.max(0, Math.min(100, currentVolume + amount)));
  }

  const currentChannel = CHANNELS.find((item) => item.id === channel)!;
  const current = adAnnouncement ?? lines[idx % lines.length];
  const classLabel = passages.find((p) => p.subject)?.subject ?? "Study class";

  return (
    <Card title="Study Radio">
      <div className="rounded-2xl border border-slate-950 bg-gradient-to-br from-slate-800 via-slate-900 to-black p-4 text-slate-100 shadow-inner sm:p-5">
        <div className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-white/10 pb-3">
          <div className="flex items-center gap-2">
            <span className={`h-2.5 w-2.5 rounded-full ${onAir ? "animate-pulse bg-red-500 shadow-[0_0_10px_#ef4444]" : "bg-slate-500"}`} />
            <span className="text-xs font-bold tracking-[0.2em] text-amber-300">STUDY RADIO</span>
            <span className="rounded border border-white/15 px-2 py-0.5 text-[10px] tracking-wider text-slate-300">{onAir ? "ON AIR" : "STANDBY"}</span>
          </div>
          <span className="text-[10px] tracking-[0.18em] text-slate-400">FM / LEARNING BAND</span>
        </div>

        <div className="grid gap-4 md:grid-cols-[minmax(0,1.1fr)_minmax(0,1fr)]">
          <div className="flex min-h-56 items-center justify-center rounded-xl border border-slate-700 bg-slate-950 p-4">
            <div className="relative h-44 w-full max-w-sm overflow-hidden rounded-lg border border-slate-700 bg-[radial-gradient(circle,_#64748b_1.2px,_#111827_1.8px)] bg-[length:9px_9px] shadow-inner" role="img" aria-label={`Student image, class ${classLabel}`}>
              <svg viewBox="0 0 320 170" className="absolute inset-0 h-full w-full" aria-hidden="true">
                <ellipse cx="160" cy="154" rx="112" ry="10" fill="#0f172a" opacity="0.9" />
                <path d="M76 132 L244 132 L232 146 L88 146 Z" fill="#78350f" />
                <path d="M92 132 L228 132 L228 138 L92 138 Z" fill="#b45309" />
                <circle cx="160" cy="54" r="25" fill="#f2c6a0" />
                <path d="M134 54 Q136 20 160 22 Q184 20 186 54 Q177 39 160 37 Q143 39 134 54 Z" fill="#1f2937" />
                <path d="M140 63 Q160 78 180 63 L186 112 Q160 126 134 112 Z" fill="#38bdf8" />
                <path d="M137 68 Q118 84 112 108 L126 114 Q137 92 146 85 Z" fill="#f2c6a0" />
                <path d="M183 68 Q202 84 208 108 L194 114 Q183 92 174 85 Z" fill="#f2c6a0" />
                <path d="M108 108 L160 94 L212 108 L205 131 L160 119 L115 131 Z" fill="#fef3c7" stroke="#b45309" strokeWidth="2" />
                <path d="M160 94 L160 119" stroke="#b45309" strokeWidth="2" />
                <path d="M121 109 Q160 117 199 109" stroke="#d97706" strokeWidth="1.5" fill="none" />
                <path d="M121 116 Q160 124 199 116" stroke="#d97706" strokeWidth="1.5" fill="none" />
                <rect x="141" y="30" width="38" height="11" rx="5.5" fill="#0f172a" />
                <circle cx="141" cy="36" r="9" fill="#f59e0b" stroke="#0f172a" strokeWidth="4" />
                <circle cx="179" cy="36" r="9" fill="#f59e0b" stroke="#0f172a" strokeWidth="4" />
                <path d="M141 36 Q160 14 179 36" stroke="#0f172a" strokeWidth="4" fill="none" />
                <path d="M121 30 Q120 72 134 72" stroke="#0f172a" strokeWidth="3" fill="none" />
              </svg>
              <span className="absolute bottom-2 left-2 max-w-[80%] truncate rounded bg-black/70 px-2 py-1 text-[10px] font-semibold uppercase tracking-wider text-amber-300" title={classLabel}>
                Class · {classLabel}
              </span>
            </div>
          </div>

          <div className="flex flex-col gap-3">
            <div className="rounded-lg border border-amber-900/70 bg-[#24190b] p-3 shadow-inner">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <p className="text-[10px] uppercase tracking-[0.18em] text-amber-500">Tuned frequency</p>
                  <p className="font-mono text-3xl font-bold tracking-wider text-amber-300">{currentChannel.frequency}<span className="ml-1 text-xs">MHz</span></p>
                </div>
                <span className="mt-1 rounded bg-amber-950/70 px-2 py-1 text-xs text-amber-200">{STATIONS.find((station) => station.id === lang)?.tag}</span>
              </div>
              <p className="mt-1 text-sm font-medium text-amber-100">{currentChannel.label}</p>
              <p className="mt-2 min-h-12 rounded bg-black/40 px-2 py-1.5 text-xs leading-5 text-amber-100/90" aria-live="polite">
                {adAnnouncement ? `ADVERTISEMENT: ${current}` : current}
              </p>
            </div>

            <div className="rounded-lg border border-slate-700 bg-slate-800/80 p-3">
              <div className="mb-2 flex items-center justify-between">
                <label htmlFor="radio-frequency" className="text-xs font-semibold uppercase tracking-wider text-slate-300">Frequency tuner</label>
                <span className="font-mono text-xs text-amber-300">{currentChannel.frequency} MHz</span>
              </div>
              <input
                id="radio-frequency"
                type="range"
                min={0}
                max={CHANNELS.length - 1}
                step={1}
                value={CHANNELS.findIndex((item) => item.id === channel)}
                onChange={(event) => changeChannel(CHANNELS[Number(event.target.value)].id)}
                aria-label="Change radio frequency"
                className="w-full accent-amber-400"
              />
              <div className="mt-2 grid grid-cols-2 gap-2">
                {CHANNELS.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => changeChannel(item.id)}
                    aria-pressed={channel === item.id}
                    className={`rounded-md border px-2.5 py-2 text-left transition-colors ${channel === item.id ? "border-amber-400 bg-amber-400/15 text-amber-200" : "border-slate-600 bg-slate-900/70 text-slate-300 hover:border-slate-400"}`}
                  >
                    <span className="block text-xs font-semibold">{item.label}</span>
                    <span className="font-mono text-[10px] text-slate-400">{item.frequency} MHz</span>
                  </button>
                ))}
              </div>
            </div>
          </div>
        </div>

        <div className="mt-4 grid gap-3 rounded-lg border border-slate-700 bg-slate-800/60 p-3 sm:grid-cols-[auto_minmax(0,1fr)_auto] sm:items-center">
          <div className="flex flex-wrap items-center gap-2">
            <Btn onClick={toggle} className="bg-amber-500 text-black hover:bg-amber-400">{onAir ? "Stop radio" : "Power / Tune in"}</Btn>
            <Btn variant="ghost" onClick={() => setIdx((i) => (i + 1) % lines.length)} className="border-slate-600 bg-slate-900 hover:bg-slate-300">Next update</Btn>
          </div>

          <div className="flex items-center gap-2">
            <button type="button" onClick={() => changeVolume(-10)} aria-label="Volume down" disabled={volume === 0} className="h-9 w-9 rounded-full border border-slate-600 bg-slate-900 text-lg font-semibold text-slate-100 disabled:opacity-40">−</button>
            <label htmlFor="radio-volume" className="sr-only">Volume</label>
            <input id="radio-volume" type="range" min={0} max={100} step={5} value={volume} onChange={(event) => setVolume(Number(event.target.value))} aria-label="Volume" className="w-full accent-amber-400" />
            <button type="button" onClick={() => changeVolume(10)} aria-label="Volume up" disabled={volume === 100} className="h-9 w-9 rounded-full border border-slate-600 bg-slate-900 text-lg font-semibold text-slate-100 disabled:opacity-40">+</button>
            <span className="w-10 text-right font-mono text-xs text-slate-300">{volume}%</span>
          </div>

          <div className="flex items-center gap-1" aria-label="Broadcast language">
            <span className="mr-1 text-[10px] uppercase tracking-wider text-slate-400">Language</span>
            {STATIONS.map((station) => (
              <button key={station.id} type="button" onClick={() => setLang(station.id)} aria-pressed={lang === station.id} className={`rounded px-2 py-1 text-xs ${lang === station.id ? "bg-amber-400 text-slate-950" : "bg-slate-900 text-slate-300 hover:bg-slate-700"}`}>
                {station.label}
              </button>
            ))}
          </div>
        </div>

        <div className="mt-3 grid grid-cols-12 gap-1" aria-hidden="true">
          {Array.from({ length: 24 }).map((_, i) => (
            <div key={i} className="rounded-sm bg-amber-400" style={{ height: `${8 + ((i * 7) % 20)}px`, opacity: onAir ? 0.9 : 0.2 }} />
          ))}
        </div>
      </div>
    </Card>
  );
}
