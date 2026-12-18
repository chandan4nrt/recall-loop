"use client";
import { useState } from "react";
import { post, type User } from "@/lib/client";
import { Btn, ErrorNote, inputCls } from "./ui";

export default function AuthGate({ onAuthed }: { onAuthed: (u: User) => void }) {
  const [mode, setMode] = useState<"login" | "register">("login");
  const [role, setRole] = useState<"student" | "teacher" | "admin">("student");
  const [displayName, setDisplayName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [teacherCode, setTeacherCode] = useState("");
  const [adminCode, setAdminCode] = useState("");
  const [joinCode, setJoinCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const body = mode === "login" ? { email, password } : { email, password, displayName, role, teacherCode: teacherCode || undefined, adminCode: adminCode || undefined, joinCode: joinCode || undefined };
      const r = await post<{ user: User }>(`/api/auth/${mode}`, body);
      onAuthed(r.user);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto flex min-h-screen max-w-md flex-col justify-center px-4 py-10">
      <h1 className="text-3xl font-semibold">Recall Loop</h1>
      <p className="mt-1 text-slate-600">Learn a chapter by writing the questions yourself.</p>

      <form onSubmit={submit} className="mt-6 space-y-4 rounded-lg border border-line bg-white p-5">
        <h2 className="text-lg font-semibold">{mode === "login" ? "Sign in" : "Create your account"}</h2>

        {mode === "register" && (
          <>
            <fieldset className="flex gap-4 text-sm">
              <legend className="mb-1 font-medium">I am a</legend>
              {(["student", "teacher", "admin"] as const).map((r) => (
                <label key={r} className="flex items-center gap-2">
                  <input type="radio" name="role" checked={role === r} onChange={() => setRole(r)} />
                  {r === "student" ? "Student" : r === "teacher" ? "Teacher" : "Admin"}
                </label>
              ))}
            </fieldset>
            <label className="block">
              <span className="mb-1 block text-sm font-medium">Your name</span>
              <input className={inputCls} value={displayName} onChange={(e) => setDisplayName(e.target.value)} autoComplete="name" required />
            </label>
          </>
        )}

        <label className="block">
          <span className="mb-1 block text-sm font-medium">Email</span>
          <input type="email" className={inputCls} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="email" required />
        </label>
        <label className="block">
          <span className="mb-1 block text-sm font-medium">Password</span>
          <input type="password" className={inputCls} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete={mode === "login" ? "current-password" : "new-password"} minLength={mode === "register" ? 8 : 1} required />
          {mode === "register" && <span className="mt-1 block text-xs text-slate-500">At least 8 characters.</span>}
        </label>

        {mode === "register" && role === "teacher" && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Teacher code</span>
            <input className={inputCls} value={teacherCode} onChange={(e) => setTeacherCode(e.target.value)} />
            <span className="mt-1 block text-xs text-slate-500">Set by whoever runs this app. The very first teacher can leave it empty if no code was configured.</span>
          </label>
        )}
        {mode === "register" && role === "admin" && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Admin code</span>
            <input className={inputCls} value={adminCode} onChange={(e) => setAdminCode(e.target.value)} />
            <span className="mt-1 block text-xs text-slate-500">Set by whoever runs this app as <code>ADMIN_SIGNUP_CODE</code>. The very first admin can leave it empty if no code was configured.</span>
          </label>
        )}
        {mode === "register" && role === "student" && (
          <label className="block">
            <span className="mb-1 block text-sm font-medium">Section code (optional)</span>
            <input className={inputCls} value={joinCode} onChange={(e) => setJoinCode(e.target.value.toUpperCase())} maxLength={12} />
            <span className="mt-1 block text-xs text-slate-500">Your teacher gives you your section code. You can add it later too.</span>
          </label>
        )}

        <ErrorNote message={error} />
        <Btn type="submit" disabled={busy} className="w-full">
          {busy ? "One moment…" : mode === "login" ? "Sign in" : "Create account"}
        </Btn>
        <p className="text-center text-sm text-slate-600">
          {mode === "login" ? "New here?" : "Already have an account?"}{" "}
          <button type="button" className="text-accent underline underline-offset-2" onClick={() => { setMode(mode === "login" ? "register" : "login"); setError(null); }}>
            {mode === "login" ? "Create an account" : "Sign in"}
          </button>
        </p>
      </form>
    </div>
  );
}
