import type Database from "better-sqlite3";

/** Single source of truth for the schema (app + seed script). */
export function migrate(db: Database.Database) {
  db.exec(`
    CREATE TABLE IF NOT EXISTS recipients (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      email       TEXT NOT NULL UNIQUE,
      name        TEXT NOT NULL DEFAULT '',
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS lists (
      id          INTEGER PRIMARY KEY AUTOINCREMENT,
      name        TEXT NOT NULL,
      created_at  TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS list_members (
      list_id       INTEGER NOT NULL REFERENCES lists(id) ON DELETE CASCADE,
      recipient_id  INTEGER NOT NULL REFERENCES recipients(id) ON DELETE CASCADE,
      PRIMARY KEY (list_id, recipient_id)
    );

    CREATE TABLE IF NOT EXISTS campaigns (
      id            INTEGER PRIMARY KEY AUTOINCREMENT,
      subject       TEXT NOT NULL,
      html          TEXT NOT NULL,
      from_name     TEXT NOT NULL DEFAULT '',
      list_id       INTEGER REFERENCES lists(id) ON DELETE SET NULL,
      status        TEXT NOT NULL DEFAULT 'draft',   -- draft | sending | sent
      track_opens   INTEGER NOT NULL DEFAULT 1,
      track_clicks  INTEGER NOT NULL DEFAULT 1,
      created_at    TEXT NOT NULL DEFAULT (datetime('now')),
      sent_at       TEXT
    );

    -- One row per campaign x recipient. The tracking pixel and click
    -- redirects both resolve here, which is what makes per-person
    -- attribution possible.
    CREATE TABLE IF NOT EXISTS sends (
      id              INTEGER PRIMARY KEY AUTOINCREMENT,
      campaign_id     INTEGER NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
      recipient_id    INTEGER NOT NULL REFERENCES recipients(id) ON DELETE CASCADE,
      token           TEXT NOT NULL UNIQUE,
      status          TEXT NOT NULL DEFAULT 'pending', -- pending | sent | failed | bounced
      error           TEXT,
      message_id      TEXT,
      sent_at         TEXT,
      open_count      INTEGER NOT NULL DEFAULT 0,
      first_opened_at TEXT,
      last_opened_at  TEXT,
      click_count     INTEGER NOT NULL DEFAULT 0,
      first_clicked_at TEXT,
      replied         INTEGER NOT NULL DEFAULT 0,
      unsubscribed_at TEXT,
      UNIQUE (campaign_id, recipient_id)
    );

    CREATE TABLE IF NOT EXISTS events (
      id         INTEGER PRIMARY KEY AUTOINCREMENT,
      send_id    INTEGER NOT NULL REFERENCES sends(id) ON DELETE CASCADE,
      type       TEXT NOT NULL,      -- open | click | reply | unsubscribe
      url        TEXT,
      user_agent TEXT,
      ip         TEXT,
      created_at TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE INDEX IF NOT EXISTS idx_events_send   ON events(send_id);
    CREATE INDEX IF NOT EXISTS idx_events_type   ON events(type, created_at);
    CREATE INDEX IF NOT EXISTS idx_sends_camp    ON sends(campaign_id, status);
    CREATE INDEX IF NOT EXISTS idx_sends_token   ON sends(token);
  `);
}
