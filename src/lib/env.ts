import path from "node:path";

const num = (v: string | undefined, d: number) => {
  const n = v === undefined ? NaN : Number(v);
  return Number.isFinite(n) ? n : d;
};

export const env = {
  get databaseUrl() {
    return process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/learning";
  },
  get uploadsDir() {
    return path.resolve(process.env.UPLOADS_DIR?.trim() || path.join(process.cwd(), "uploads"));
  },
  get ollamaBaseUrl() {
    return (process.env.OLLAMA_BASE_URL ?? "http://localhost:11434").replace(/\/$/, "");
  },
  get chatModel() {
    return process.env.OLLAMA_CHAT_MODEL ?? "qwen2.5:7b-instruct";
  },
  get embedModel() {
    return process.env.OLLAMA_EMBED_MODEL ?? "nomic-embed-text";
  },
  get visionModel() {
    return process.env.OLLAMA_VISION_MODEL ?? "qwen2.5vl:7b";
  },
  get numCtx() {
    return num(process.env.OLLAMA_NUM_CTX, 8192);
  },
  get ollamaTimeoutMs() {
    return num(process.env.OLLAMA_TIMEOUT_MS, 900_000);
  },
  get llmDebug() {
    return process.env.LLM_DEBUG === "1";
  },
  get minCriticalCoverage() {
    return num(process.env.MIN_CRITICAL_COVERAGE, 0.6);
  },
  get maxStuckRatio() {
    return num(process.env.MAX_STUCK_RATIO, 0.5);
  },
  get mutationsPerCycle() {
    return Math.max(1, Math.min(6, Math.round(num(process.env.MUTATIONS_PER_CYCLE, 3))));
  },
};

export const EMBED_DIM = 768;
