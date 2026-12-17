import { Agent, fetch as undiciFetch } from "undici";
import { z } from "zod";
import { zodToJsonSchema } from "zod-to-json-schema";
import { EMBED_DIM, env } from "./env";

export class OllamaError extends Error {}

// Node's default fetch gives up after 5 minutes without response headers, which local CPU inference can exceed.
const agent = new Agent({ headersTimeout: 0, bodyTimeout: 0, connectTimeout: 15_000 });

type OllamaResponse = Awaited<ReturnType<typeof undiciFetch>>;

async function ollamaPost(path: string, body: unknown): Promise<OllamaResponse> {
  let res: OllamaResponse;
  try {
    // undici's own fetch is used so the dispatcher (which disables Node's 5-minute header timeout) matches its version.
    res = await undiciFetch(`${env.ollamaBaseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
      signal: AbortSignal.timeout(env.ollamaTimeoutMs),
      dispatcher: agent,
    });
  } catch (e) {
    const err = e as Error & { cause?: { code?: string } };
    if (err.name === "TimeoutError") {
      throw new OllamaError(`Ollama did not answer within ${Math.round(env.ollamaTimeoutMs / 1000)}s. Use a smaller model or raise OLLAMA_TIMEOUT_MS.`);
    }
    throw new OllamaError(`Cannot reach Ollama at ${env.ollamaBaseUrl} (${err.cause?.code ?? err.message}).`);
  }
  if (res.status === 404) {
    throw new OllamaError(`Ollama says the model is missing. Run: ollama pull ${path === "/api/embed" ? env.embedModel : env.chatModel}`);
  }
  if (!res.ok) throw new OllamaError(`Ollama ${path} failed (${res.status}): ${(await res.text()).slice(0, 300)}`);
  return res;
}

type ChatJsonOptions<S extends z.ZodTypeAny> = {
  system: string;
  user: string;
  /** Base64 images (no data: prefix) for vision models. */
  images?: string[];
  /** Overrides the default chat model, e.g. the vision model. */
  model?: string;
  schema: S;
  temperature?: number;
  retries?: number;
  /** Hard rule: return an error string to force a retry. If every attempt fails, the call throws. */
  validate?: (value: z.output<S>) => string | null;
  /** Soft rule: forces a retry, but if retries run out the best parsed output is still returned. */
  soft?: (value: z.output<S>) => string | null;
};

/** Ollama /api/chat with native structured output (`format` = JSON schema). */
export async function chatJson<S extends z.ZodTypeAny>(opts: ChatJsonOptions<S>): Promise<z.output<S>> {
  const format = zodToJsonSchema(opts.schema, { target: "jsonSchema7", $refStrategy: "none" }) as Record<string, unknown>;
  delete format.$schema;

  const messages: { role: string; content: string; images?: string[] }[] = [
    { role: "system", content: opts.system },
    { role: "user", content: opts.user, ...(opts.images?.length ? { images: opts.images } : {}) },
  ];
  const retries = opts.retries ?? 2;
  let lastError = "";
  let lastRaw = "";
  let fallback: z.output<S> | undefined;

  for (let attempt = 0; attempt <= retries; attempt++) {
    const res = await ollamaPost("/api/chat", {
      model: opts.model ?? env.chatModel,
      messages,
      stream: false,
      think: false,
      format,
      options: { temperature: opts.temperature ?? 0, num_ctx: env.numCtx },
    });
    const data = (await res.json()) as { message?: { content?: string } };
    const content = data.message?.content ?? "";
    lastRaw = content;
    if (env.llmDebug) console.log(`[llm attempt ${attempt}]`, content.slice(0, 1500));

    try {
      const parsed = opts.schema.parse(JSON.parse(content));
      const hard = opts.validate?.(parsed);
      if (hard) throw new Error(hard);
      const soft = opts.soft?.(parsed);
      if (soft) {
        fallback = parsed;
        throw new Error(soft);
      }
      return parsed;
    } catch (e) {
      lastError = e instanceof Error ? e.message.slice(0, 600) : String(e);
      messages.push({ role: "assistant", content });
      messages.push({ role: "user", content: `That answer was rejected: ${lastError}\nReturn corrected JSON that satisfies the schema and the rules. JSON only.` });
    }
  }
  if (fallback !== undefined) return fallback;
  throw new Error(`The model's answer could not be used after ${retries + 1} tries (${lastError}). Last output began: ${lastRaw.slice(0, 240)}`);
}

/** Ollama /api/embed. nomic-embed-text expects task prefixes; other models ignore them. */
export async function embedTexts(texts: string[], kind: "document" | "query"): Promise<number[][]> {
  if (texts.length === 0) return [];
  const prefix = env.embedModel.includes("nomic") ? (kind === "document" ? "search_document: " : "search_query: ") : "";
  const res = await ollamaPost("/api/embed", { model: env.embedModel, input: texts.map((t) => prefix + t) });
  const data = (await res.json()) as { embeddings?: number[][] };
  const out = data.embeddings ?? [];
  if (out.length !== texts.length) throw new OllamaError("Embedding count mismatch");
  for (const e of out) {
    if (e.length !== EMBED_DIM) {
      throw new OllamaError(`Embedding model returned ${e.length} numbers but the database expects ${EMBED_DIM}. Use a 768-dim model such as nomic-embed-text.`);
    }
  }
  return out;
}
