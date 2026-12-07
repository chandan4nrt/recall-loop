"use client";
import type { ButtonHTMLAttributes, ReactNode } from "react";

export const inputCls =
  "w-full rounded-md border border-line bg-white px-3 py-2 text-[15px] text-ink placeholder:text-slate-400 focus:border-accent";

export function Card({ title, action, children, className = "" }: { title?: string; action?: ReactNode; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-lg border border-line bg-white p-5 ${className}`}>
      {(title || action) && (
        <header className="mb-3 flex items-center justify-between gap-3">
          {title && <h2 className="text-lg font-semibold">{title}</h2>}
          {action}
        </header>
      )}
      {children}
    </section>
  );
}

type BtnProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: "primary" | "ghost" | "warn" | "danger" };

export function Btn({ variant = "primary", className = "", ...p }: BtnProps) {
  const styles = {
    primary: "bg-accent text-white hover:bg-accent-deep",
    ghost: "border border-line bg-white text-ink hover:bg-desk",
    warn: "bg-mark text-ink hover:brightness-95",
    danger: "bg-red-700 text-white hover:bg-red-800",
  }[variant];
  return (
    <button
      {...p}
      className={`rounded-md px-3.5 py-2 text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50 ${styles} ${className}`}
    />
  );
}

export function Pill({ tone = "neutral", children }: { tone?: "neutral" | "good" | "warn" | "bad"; children: ReactNode }) {
  const t = {
    neutral: "bg-desk text-slate-700 border-line",
    good: "bg-accent-soft text-accent-deep border-accent/30",
    warn: "bg-amber-50 text-amber-900 border-amber-300",
    bad: "bg-red-50 text-red-800 border-red-300",
  }[tone];
  return <span className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-medium ${t}`}>{children}</span>;
}

export function ErrorNote({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
      {message}
    </p>
  );
}

export function Busy({ label }: { label: string }) {
  return (
    <p role="status" className="text-sm text-slate-600">
      {label}
    </p>
  );
}

export function Empty({ children }: { children: ReactNode }) {
  return <p className="rounded-md border border-dashed border-line bg-desk px-4 py-6 text-center text-sm text-slate-600">{children}</p>;
}

export const metricTone = (state: string) => (state === "optimal" ? "good" : state === "overloaded" ? "bad" : "warn") as "good" | "bad" | "warn";
