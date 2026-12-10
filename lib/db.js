import "server-only";
import { neon } from "@neondatabase/serverless";

let database;

export function getDatabase() {
  const connectionString = process.env.DATABASE_URL;
  if (!connectionString) {
    throw new Error("DATABASE_URL is required for server-side database access.");
  }

  if (!database) {
    database = neon(connectionString);
  }

  return database;
}
