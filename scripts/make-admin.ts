import "dotenv/config";
import { sql } from "../src/lib/db";

/** Promotes an existing account to administrator: npm run admin:create -- you@example.com */
async function main() {
  const email = (process.argv[2] ?? "").trim().toLowerCase();
  if (!email) throw new Error("Usage: npm run admin:create -- you@example.com  (register that account first)");
  const r = await sql<{ id: string }[]>`UPDATE users SET role = 'admin' WHERE lower(email) = ${email} RETURNING id`;
  if (!r[0]) throw new Error(`No account with email ${email}. Register it first.`);
  console.log(`${email} is now an administrator.`);
  await sql.end();
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
