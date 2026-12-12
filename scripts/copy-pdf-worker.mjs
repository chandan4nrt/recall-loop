import { copyFile, mkdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import path from "node:path";

const src = path.join(process.cwd(), "node_modules", "pdfjs-dist", "build", "pdf.worker.min.js");
const destDir = path.join(process.cwd(), "public");
const dest = path.join(destDir, "pdf.worker.min.js");

if (!existsSync(src)) {
  console.warn("[pdf-worker] pdfjs-dist is not installed; skipping worker copy.");
  process.exit(0);
}

await mkdir(destDir, { recursive: true });
await copyFile(src, dest);
console.log("[pdf-worker] copied pdfjs worker to public/pdf.worker.min.js");
