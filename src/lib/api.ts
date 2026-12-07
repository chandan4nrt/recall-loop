import { NextResponse } from "next/server";
import { z } from "zod";
import { HttpError } from "./errors";
import { OllamaError } from "./ollama";

export const runtime = "nodejs";

export async function parseBody<S extends z.ZodTypeAny>(req: Request, schema: S): Promise<{ ok: true; data: z.output<S> } | { ok: false; res: NextResponse }> {
  const origin = req.headers.get("origin");
  const host = req.headers.get("host");
  if (origin && host) {
    let sameSite = false;
    try {
      sameSite = new URL(origin).host === host;
    } catch {
      /* malformed origin */
    }
    if (!sameSite) return { ok: false, res: NextResponse.json({ error: "Cross-site request blocked." }, { status: 403 }) };
  }
  let raw: unknown;
  try {
    raw = await req.json();
  } catch {
    return { ok: false, res: NextResponse.json({ error: "Request body must be JSON." }, { status: 400 }) };
  }
  const r = schema.safeParse(raw);
  if (!r.success) {
    return { ok: false, res: NextResponse.json({ error: "Invalid request.", issues: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) }, { status: 400 }) };
  }
  return { ok: true, data: r.data };
}

export function parseQuery<S extends z.ZodTypeAny>(url: string, schema: S): { ok: true; data: z.output<S> } | { ok: false; res: NextResponse } {
  const params = Object.fromEntries(new URL(url).searchParams.entries());
  const r = schema.safeParse(params);
  if (!r.success) return { ok: false, res: NextResponse.json({ error: "Invalid query.", issues: r.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`) }, { status: 400 }) };
  return { ok: true, data: r.data };
}

export async function handle(fn: () => Promise<NextResponse>): Promise<NextResponse> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof HttpError) return NextResponse.json({ error: e.message, hint: e.hint }, { status: e.status });
    const message = e instanceof Error ? e.message : "Unexpected error";
    console.error("[api]", e);
    if (e instanceof OllamaError) return NextResponse.json({ error: message, hint: "Is Ollama running and are the models pulled?" }, { status: 503 });
    if (/ECONNREFUSED|password authentication|does not exist/.test(message)) {
      return NextResponse.json({ error: "Database not reachable or not migrated.", hint: "Run docker compose up -d db && npm run db:migrate" }, { status: 503 });
    }
    return NextResponse.json({ error: message }, { status: 500 });
  }
}

export const notFound = (what: string) => NextResponse.json({ error: `${what} not found.` }, { status: 404 });

/** Tiny in-memory rate limiter (per process). Replace with Redis in multi-instance deployments. */
const hits = new Map<string, number[]>();
export function rateLimited(key: string, max: number, windowMs: number): boolean {
  const now = Date.now();
  const arr = (hits.get(key) ?? []).filter((t) => now - t < windowMs);
  if (arr.length >= max) {
    hits.set(key, arr);
    return true;
  }
  arr.push(now);
  hits.set(key, arr);
  return false;
}
