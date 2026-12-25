import { neon } from "@neondatabase/serverless";
import { drizzle, type NeonHttpDatabase } from "drizzle-orm/neon-http";

let cachedDb: NeonHttpDatabase | null = null;

export function getDb(): NeonHttpDatabase {
  if (cachedDb) {
    return cachedDb;
  }

  const databaseUrl = process.env.NEON_DATABASE_URL;
  if (!databaseUrl) {
    throw new Error(
      "Missing NEON_DATABASE_URL environment variable. Configure it in .env.local or your deployment settings.",
    );
  }

  const sql = neon(databaseUrl);
  cachedDb = drizzle(sql);
  return cachedDb;
}
