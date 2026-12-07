"use client";
import { useEffect, useRef, useState } from "react";
import { post } from "@/lib/client";
import { Btn } from "./ui";

type Kind = "tab_away" | "face_missing" | "multiple_faces" | "camera_blocked" | "camera_declined" | "camera_unavailable";
type FaceDetectorLike = { detect: (img: CanvasImageSource) => Promise<unknown[]> };

/**
 * Optional quiz integrity check, switched on by the teacher and allowed by the school.
 * Everything runs in this browser. No video or image is recorded or sent: only the kind and time of an event
 * ("face not in view", "left the tab") is logged, for the teacher to review. Nothing is penalised automatically.
 */
export default function IntegrityCamera({ quizId, onReady }: { quizId: string; onReady: () => void }) {
  const [phase, setPhase] = useState<"consent" | "running" | "declined">("consent");
  const [detector, setDetector] = useState<"face" | "basic" | null>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const lastSent = useRef<Partial<Record<Kind, number>>>({});

  const log = (kind: Kind) => {
    const now = Date.now();
    if (now - (lastSent.current[kind] ?? 0) < 30_000) return; // at most once per 30 seconds per kind
    lastSent.current[kind] = now;
    post(`/api/quizzes/${quizId}/integrity`, { kind }).catch(() => undefined);
  };

  // Tab and window changes are reliable and need no camera.
  useEffect(() => {
    const away = () => document.hidden && log("tab_away");
    document.addEventListener("visibilitychange", away);
    return () => document.removeEventListener("visibilitychange", away);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [quizId]);

  async function start() {
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ video: { width: 320, height: 240 }, audio: false });
      streamRef.current = stream;
      setPhase("running");
      onReady();
    } catch {
      log("camera_declined");
      setPhase("declined");
      onReady();
    }
  }

  useEffect(() => {
    if (phase !== "running" || !streamRef.current || !videoRef.current) return;
    const video = videoRef.current;
    video.srcObject = streamRef.current;
    void video.play().catch(() => undefined);
    const Face = (window as unknown as { FaceDetector?: new (o?: object) => FaceDetectorLike }).FaceDetector;
    const fd = Face ? new Face({ fastMode: true, maxDetectedFaces: 3 }) : null;
    setDetector(fd ? "face" : "basic");
    if (!fd) log("camera_unavailable");
    const canvas = document.createElement("canvas");
    canvas.width = 160;
    canvas.height = 120;
    let dark = 0;
    let none = 0;
    const timer = setInterval(async () => {
      const ctx = canvas.getContext("2d", { willReadFrequently: true });
      if (!ctx || video.readyState < 2) return;
      ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
      const px = ctx.getImageData(0, 0, canvas.width, canvas.height).data;
      let sum = 0;
      for (let i = 0; i < px.length; i += 16) sum += (px[i] + px[i + 1] + px[i + 2]) / 3;
      dark = sum / (px.length / 16) < 18 ? dark + 1 : 0;
      if (dark >= 3) log("camera_blocked");
      if (fd) {
        try {
          const faces = await fd.detect(canvas);
          none = faces.length === 0 ? none + 1 : 0;
          if (none >= 3) log("face_missing");
          if (faces.length >= 2) log("multiple_faces");
        } catch {
          /* detector failed this frame */
        }
      }
    }, 2000);
    return () => {
      clearInterval(timer);
      streamRef.current?.getTracks().forEach((t) => t.stop());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [phase]);

  useEffect(() => () => streamRef.current?.getTracks().forEach((t) => t.stop()), []);

  if (phase === "consent") {
    return (
      <div role="dialog" aria-label="Camera check" className="space-y-3 rounded-lg border border-amber-300 bg-amber-50 p-4 text-sm">
        <p className="font-medium">Your teacher turned on a camera check for this quiz.</p>
        <ul className="list-disc space-y-1 pl-5">
          <li>Your camera is checked inside this browser. Nothing is recorded, saved or sent.</li>
          <li>Only short notes such as “face not in view” or “left this tab” are sent, with the time. Your teacher can see how many.</li>
          <li>Nothing is marked down automatically. A teacher decides what, if anything, the notes mean.</li>
          <li>You can say no. Your teacher will then see that you declined and can check your quiz another way.</li>
        </ul>
        <div className="flex gap-2">
          <Btn onClick={start}>Turn on camera and start</Btn>
          <Btn
            variant="ghost"
            onClick={() => {
              log("camera_declined");
              setPhase("declined");
              onReady();
            }}
          >
            Continue without camera
          </Btn>
        </div>
      </div>
    );
  }
  if (phase === "declined") return <p className="text-sm text-slate-600">Camera check skipped. Your teacher will see that.</p>;
  return (
    <div className="flex items-center gap-3 text-xs text-slate-600">
      <video ref={videoRef} muted playsInline className="h-16 w-20 rounded-md border border-line bg-black object-cover" aria-label="Your camera preview" />
      <div>
        <p className="flex items-center gap-1.5 font-medium text-red-700">
          <span className="inline-block h-2 w-2 rounded-full bg-red-600" aria-hidden /> Camera on, checks stay on this device
        </p>
        <p>{detector === "face" ? "Checking that you are in view." : "Face detection is not available in this browser, so only camera-on and tab changes are checked."}</p>
      </div>
    </div>
  );
}
