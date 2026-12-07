import { NextResponse } from "next/server";
import { handle } from "@/lib/api";
import { requireUser } from "@/lib/auth";
import { sql } from "@/lib/db";
import { env } from "@/lib/env";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const has = (names: string[], want: string) => names.some((n) => n === want || n === `${want}:latest` || n.split(":")[0] === want.split(":")[0] && !want.includes(":"));

/** Plain-language setup check so a missing model or database is obvious instead of a vague error. */
export async function GET() {
  return handle(async () => {
    await requireUser();
    const problems: string[] = [];

    let db = false;
    let pgvector: string | null = null;
    try {
      const r = await sql<{ v: string | null }[]>`SELECT (SELECT extversion FROM pg_extension WHERE extname = 'vector') AS v`;
      db = true;
      pgvector = r[0]?.v ?? null;
      if (!pgvector) problems.push("The database has no pgvector extension. Run npm run db:migrate.");
    } catch {
      problems.push("The database is not reachable. Start it and run npm run db:migrate.");
    }

    let ollama = false;
    let models: string[] = [];
    try {
      const res = await fetch(`${env.ollamaBaseUrl}/api/tags`, { signal: AbortSignal.timeout(5000) });
      if (res.ok) {
        ollama = true;
        models = ((await res.json()) as { models?: { name: string }[] }).models?.map((m) => m.name) ?? [];
      } else problems.push(`Ollama answered with an error (${res.status}).`);
    } catch {
      problems.push(`Ollama is not reachable at ${env.ollamaBaseUrl}. Start it with: ollama serve`);
    }
    const chatReady = ollama && has(models, env.chatModel);
    const embedReady = ollama && has(models, env.embedModel);
    if (ollama && !chatReady) problems.push(`The writing model is not downloaded. Run: ollama pull ${env.chatModel}`);
    if (ollama && !embedReady) problems.push(`The embedding model is not downloaded. Run: ollama pull ${env.embedModel}`);

    const visionReady = ollama && has(models, env.visionModel);
    return NextResponse.json({ ok: problems.length === 0, problems, db, pgvector, ollama, chat: { model: env.chatModel, ready: chatReady }, embed: { model: env.embedModel, ready: embedReady }, vision: { model: env.visionModel, ready: visionReady, note: "Optional: only needed to read handwritten answers from photos." } });
  });
}
