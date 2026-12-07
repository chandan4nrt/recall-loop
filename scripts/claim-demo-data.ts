import "dotenv/config";
import { sql } from "../src/lib/db";

const DEMO = "00000000-0000-0000-0000-000000000001";

/** Moves everything created before logins existed (the old demo user) to a real account. */
async function main() {
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  if (!email) throw new Error("Usage: npm run db:claim -- you@example.com");
  const u = await sql<{ id: string }[]>`SELECT id FROM users WHERE lower(email) = ${email}`;
  if (!u[0]) throw new Error(`No account with email ${email}. Register first.`);
  const to = u[0].id;
  await sql.begin(async (tx) => {
    for (const t of ["chapters", "passages"]) await tx.unsafe(`UPDATE ${t} SET owner_id = $1 WHERE owner_id = $2`, [to, DEMO]);
    for (const t of ["student_questions", "mutated_questions", "review_events", "reconstruction_attempts", "challenges", "mastery_telemetry", "hint_events"]) {
      await tx.unsafe(`UPDATE ${t} SET user_id = $1 WHERE user_id = $2`, [to, DEMO]);
    }
    await tx`UPDATE passage_progress SET user_id = ${to} WHERE user_id = ${DEMO} AND NOT EXISTS (SELECT 1 FROM passage_progress x WHERE x.user_id = ${to} AND x.passage_id = passage_progress.passage_id)`;
  });
  console.log("Done. Legacy data now belongs to " + email);
  await sql.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
