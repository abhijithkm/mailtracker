/**
 * Populates the database with one realistic campaign so the dashboard has
 * something to show before you connect Gmail.
 *
 *   npm run seed
 *
 * Safe to run twice — it skips seeding if campaigns already exist.
 */
import Database from "better-sqlite3";
import { migrate } from "../src/lib/schema";
import crypto from "node:crypto";
import path from "node:path";
import fs from "node:fs";

const DATA_DIR = process.env.DATA_DIR || path.join(process.cwd(), "data");
fs.mkdirSync(DATA_DIR, { recursive: true });
const db = new Database(path.join(DATA_DIR, "mailtracker.db"));
db.pragma("journal_mode = WAL");
db.pragma("foreign_keys = ON");
migrate(db);

const existing = db.prepare("SELECT COUNT(*) AS n FROM campaigns").get() as { n: number };
if (existing.n > 0) {
  console.log("Database already has campaigns — skipping seed.");
  process.exit(0);
}

const people = [
  ["Ada Lovelace", "ada@analytical.example"],
  ["Grace Hopper", "grace@navy.example"],
  ["Alan Turing", "alan@bletchley.example"],
  ["Katherine Johnson", "katherine@nasa.example"],
  ["Linus Torvalds", "linus@kernel.example"],
  ["Margaret Hamilton", "margaret@apollo.example"],
  ["Edsger Dijkstra", "edsger@utwente.example"],
  ["Barbara Liskov", "barbara@mit.example"],
];

const list = db.prepare("INSERT INTO lists (name) VALUES (?) RETURNING id").get("Founders — Q4") as { id: number };
const insRecipient = db.prepare("INSERT INTO recipients (email, name) VALUES (?, ?) RETURNING id");
const insMember = db.prepare("INSERT INTO list_members (list_id, recipient_id) VALUES (?, ?)");

const ids: number[] = [];
for (const [name, email] of people) {
  const r = insRecipient.get(email, name) as { id: number };
  insMember.run(list.id, r.id);
  ids.push(r.id);
}

const html = `<div style="font-family:-apple-system,Segoe UI,Roboto,sans-serif;font-size:15px;line-height:1.65;color:#1f2430">
  <p>Hi {{name}},</p>
  <p>We shipped the new analytics view this morning — it shows exactly which
     documents each customer opened, with timestamps.</p>
  <p><a href="https://example.com/changelog">See the changelog &rarr;</a></p>
  <p>Worth 10 minutes on a call this week?</p>
  <p>— The team</p>
</div>`;

const campaign = db
  .prepare(
    `INSERT INTO campaigns (subject, html, from_name, list_id, status, sent_at)
     VALUES (?, ?, ?, ?, 'sent', datetime('now','-2 day')) RETURNING id`
  )
  .get("New analytics view is live", html, "Ari from MailTracker", list.id) as { id: number };

const insSend = db.prepare(
  `INSERT INTO sends (campaign_id, recipient_id, token, status, sent_at, message_id)
   VALUES (?, ?, ?, 'sent', datetime('now','-2 day'), ?)`
);
const insEvent = db.prepare(
  "INSERT INTO events (send_id, type, url, user_agent, ip, created_at) VALUES (?, ?, ?, ?, ?, ?)"
);
const bump = db.prepare(
  `UPDATE sends SET open_count = ?, first_opened_at = ?, last_opened_at = ?,
     click_count = ?, first_clicked_at = ? WHERE id = ?`
);

const uas = [
  "human:Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 Version/17.0 Safari/605.1.15",
  "proxy:GoogleImageProxy Mozilla/5.0",
  "human:Mozilla/5.0 (iPhone; CPU iPhone OS 17_1 like Mac OS X) AppleWebKit/605.1.15",
];

/** SQLite-native `datetime('now')` format, UTC — same shape the app writes. */
const sqlDate = (ms: number) =>
  new Date(ms).toISOString().replace("T", " ").replace(/\.\d+Z$/, "").replace("Z", "");

let i = 0;
for (const recipientId of ids) {
  const token = crypto.randomBytes(18).toString("base64url");
  const info = insSend.run(campaign.id, recipientId, token, `<seed-${i}@mailtracker>`);
  const sendId = Number(info.lastInsertRowid);

  // Deterministic spread: 6 of 8 open, 3 click, 1 ignores everything.
  const opens = i < 6 ? (i % 3 === 0 ? 2 : 1) : 0;
  const clicks = i < 3 ? 1 + (i % 2) : 0;

  if (opens > 0) {
    const firstAt = sqlDate(Date.now() - (i + 1) * 3600_000);
    const lastAt = sqlDate(Date.now() - (i + 1) * 1800_000);
    bump.run(opens, firstAt, lastAt, clicks, clicks ? firstAt : null, sendId);
    for (let o = 0; o < opens; o++) {
      insEvent.run(
        sendId,
        "open",
        null,
        uas[(i + o) % uas.length],
        `203.0.113.${10 + i}`,
        sqlDate(Date.now() - (i + 1) * 3600_000 + o * 600_000)
      );
    }
  }
  for (let c = 0; c < clicks; c++) {
    insEvent.run(
      sendId,
      "click",
      "https://example.com/changelog",
      uas[i % uas.length],
      `203.0.113.${10 + i}`,
      sqlDate(Date.now() - (i + 1) * 3500_000)
    );
  }
  i++;
}

// A second, draft campaign so the list view isn't empty.
db.prepare(
  "INSERT INTO campaigns (subject, html, from_name, list_id, status) VALUES (?, ?, ?, ?, 'draft')"
).run("Following up on the demo", html, "Ari from MailTracker", list.id);

console.log(
  `Seeded ${people.length} contacts, 1 sent campaign (6 opens / 3 clickers) and 1 draft.`
);
console.log("Run `npm run dev` and open http://localhost:3000");
