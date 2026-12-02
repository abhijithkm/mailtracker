import Database from "better-sqlite3";
import { migrate } from "./schema";
import fs from "node:fs";
import path from "node:path";

/**
 * Single SQLite connection, cached on globalThis so Next.js hot-reload
 * in development does not open a new handle on every request.
 */
const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
const DB_PATH = path.join(DATA_DIR, "mailtracker.db");

declare global {
  // eslint-disable-next-line no-var
  var __mailtrackerDb: Database.Database | undefined;
}

export function getDb(): Database.Database {
  if (globalThis.__mailtrackerDb) return globalThis.__mailtrackerDb;

  fs.mkdirSync(DATA_DIR, { recursive: true });
  const db = new Database(DB_PATH);
  db.pragma("journal_mode = WAL");
  db.pragma("foreign_keys = ON");
  migrate(db);
  globalThis.__mailtrackerDb = db;
  return db;
}


export type Recipient = {
  id: number;
  email: string;
  name: string;
  created_at: string;
};

export type Campaign = {
  id: number;
  subject: string;
  html: string;
  from_name: string;
  list_id: number | null;
  status: "draft" | "sending" | "sent";
  track_opens: number;
  track_clicks: number;
  created_at: string;
  sent_at: string | null;
};

export type SendRow = {
  id: number;
  campaign_id: number;
  recipient_id: number;
  token: string;
  status: string;
  error: string | null;
  message_id: string | null;
  sent_at: string | null;
  open_count: number;
  first_opened_at: string | null;
  last_opened_at: string | null;
  click_count: number;
  first_clicked_at: string | null;
  replied: number;
  unsubscribed_at: string | null;
};
