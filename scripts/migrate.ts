import "dotenv/config";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import postgres from "postgres";

async function main() {
  const url = process.env.DATABASE_URL ?? "postgres://postgres:postgres@localhost:5432/learning";
  const sql = postgres(url, { onnotice: () => {} });
  const ddl = readFileSync(join(process.cwd(), "db", "schema.sql"), "utf8");
  await sql.unsafe(ddl);
  console.log("Schema applied.");
  await sql.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
