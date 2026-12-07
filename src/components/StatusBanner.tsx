"use client";
import { useEffect, useState } from "react";
import { api } from "@/lib/client";

type Health = { ok: boolean; problems: string[] };

/** Shows plain-language setup problems (database down, model not downloaded) so failures are not a mystery. */
export default function StatusBanner() {
  const [h, setH] = useState<Health | null>(null);
  useEffect(() => {
    api<Health>("/api/health").then(setH).catch(() => undefined);
  }, []);
  if (!h || h.ok) return null;
  return (
    <div role="alert" className="rounded-md border border-amber-300 bg-amber-50 p-3 text-sm text-amber-900">
      <p className="font-medium">Setup needs attention. Some features will not work yet.</p>
      <ul className="mt-1 list-disc space-y-0.5 pl-5">
        {h.problems.map((p) => (
          <li key={p}>{p}</li>
        ))}
      </ul>
    </div>
  );
}
