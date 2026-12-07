import postgres from "postgres";
import { env } from "./env";

const g = globalThis as unknown as { __sql?: postgres.Sql };

export const sql: postgres.Sql = g.__sql ?? postgres(env.databaseUrl, { max: 10, onnotice: () => {} });
if (process.env.NODE_ENV !== "production") g.__sql = sql;

/** Single-user demo mode. Swap for a real auth session in production. */
export const DEMO_USER_ID = "00000000-0000-0000-0000-000000000001";

export const toVector = (v: number[]) => `[${v.join(",")}]`;
export const textArray = (v: string[]) => sql.array(v, 1009);
export const json = (v: unknown) => sql.json(v as postgres.JSONValue);
