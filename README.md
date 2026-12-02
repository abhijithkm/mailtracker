# MailTracker

Self-hosted open & click tracking for email you send from **Gmail**. Next.js +
TypeScript + SQLite, no Google Cloud project and no OAuth consent screen — just
a Gmail App Password.

```bash
npm install
npm run seed        # optional demo data
npm run dev         # http://localhost:3000
```

Then read **[SETUP.md](SETUP.md)** — it's the two-variable walkthrough.

## What it does

- **Sends through your Gmail account** over SMTP (`smtp.gmail.com:465`) using an
  App Password, so `From:` is you and replies land in your normal inbox.
- **One personalised copy per recipient.** Each person gets their own token, so
  an open or click resolves to a specific human, not to a campaign total.
- **Open tracking** via a 1×1 GIF at `/api/t/o/<token>.gif`.
- **Click tracking** by rewriting every `<a href>` to `/api/t/c/<token>?u=…`,
  logging the hit, then 302-ing to the real URL.
- **Per-recipient engagement page** — who opened how many times, who clicked
  what and when, plus a live activity timeline.
- **Unsubscribe** link in every email: signed, one-click (RFC 8058
  `List-Unsubscribe-Post`), and honoured across all future campaigns.
- **Proxy-aware counts.** Gmail's image proxy and Apple Mail Privacy Protection
  fire pixels without a human, so events are classified `human` / `proxy` /
  `bot` and the dashboard reports both raw and human-verified opens.

## Layout

```
src/lib/          db.ts (SQLite), schema.ts, tracking.ts (pixel/links/tokens),
                  mailer.ts (SMTP), emails.ts (contact parsing), ui.ts
src/app/api/t/    /o/[token] tracking pixel · /c/[token] click redirect
src/app/api/      campaigns · lists · recipients · send-test · settings ·
                  stats · unsubscribe/[token]
src/app/          / dashboard · /campaigns(+new,+[id]) · /lists · /settings
scripts/seed.ts   demo contacts + campaign with synthetic activity
```

No external services: analytics go to SQLite, mail goes straight to Google.
`data/mailtracker.db` is the whole database — copy it to back up.

## Endpoints worth knowing

| Route                     | Purpose                                                    |
| ------------------------- | ---------------------------------------------------------- |
| `GET /api/t/o/<token>.gif`| Log an open, return a transparent GIF (HEAD-safe, no-store)|
| `GET /api/t/c/<token>?u=` | Log a click, redirect (http/https only — never `javascript:`)|
| `GET/POST /api/unsubscribe/<jwt>` | Confirmation page + Gmail one-click POST          |
| `POST /api/campaigns/:id/send`    | Render + deliver to a whole list            |
| `POST /api/send-test`             | Same tracked email, to you, no list needed  |

## Limits to know up front

- Gmail allows ~500 recipients/day on a free account; this is a one-at-a-time
  SMTP client, not an ESP.
- If the app isn't reachable when the mail is read, the pixel can't load —
  opens go missing while the email itself is fine.
- Opens are an estimate; **clicks are the trustworthy signal**.
