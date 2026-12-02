# Setup

You only need **two values** to send and track email: your Gmail address and a
Gmail **App Password**. There is no Google Cloud project, no OAuth client, no
consent screen, and no domain verification.

Tracking happens on your own machine/server — the pixel and the link redirects
are served by this app, not by a third-party tracker.

---

## 1. Get a Gmail App Password (2 minutes)

An App Password is a 16-character code that lets *this app* send mail as you,
without ever seeing your real Google password. You can revoke it any time.

1. Turn on 2-Step Verification if you haven't:
   <https://myaccount.google.com/signinoptions/two-step-verification>
2. Open <https://myaccount.google.com/apppasswords>.
3. Name it `MailTracker` → **Create**.
4. Copy the 16-character code. Google shows it once. Spaces don't matter — paste
   it without them.

> **Don't see the App Passwords page?** It only appears when 2-Step
> Verification is on. If you're on a Google **Workspace** account your admin may
> have disabled app passwords — ask them to enable it, or use a personal Gmail
> account instead.

---

## 2. Configure the app

```bash
cp .env.example .env.local
```

Then edit `.env.local`:

| Variable | Required | What it does |
| --- | --- | --- |
| `GMAIL_USER`           | **yes**  | The Gmail address that appears in `From:` and does the sending.           |
| `GMAIL_APP_PASSWORD`   | **yes**  | The 16-character code from step 1.                                          |
| `GMAIL_FROM_NAME`      | no       | Display name, e.g. `Ari from Acme`.                                         |
| `UNSUBSCRIBE_SECRET`   | yes\*    | Signs unsubscribe links so strangers can't forge them.                    |
| `PUBLIC_BASE_URL`      | yes\*    | Absolute URL baked into the pixel and every tracked link.                 |

\* Already filled in for you if `.env.local` was generated for this workspace —
generate your own with:

```bash
node -e "console.log(require('crypto').randomBytes(32).toString('base64url'))"
```

### `PUBLIC_BASE_URL`, and why it matters

Recipients' mail clients have to reach this app for a pixel to fire or a click
to be logged. So the value must be reachable **from their device**:

- **Local testing on your own machine, sending to yourself** —
  `http://localhost:3000` is fine.
- **Anywhere else** (a phone on 4G, a recipient, a hosted preview) — use a
  public HTTPS URL, e.g. your tunnel or deployed domain. If it isn't reachable,
  the email still sends perfectly; you just won't see opens.
- Leave it unset and the app falls back to the request's own host, which is
  usually right behind a proxy.

---

## 3. Run it

```bash
npm install
npm run seed     # optional: 8 demo contacts + one campaign with fake activity
npm run dev      # http://localhost:3000
```

Open **Setup** in the app (`/settings`) — the "Gmail connection" card should say
**connected**. If it doesn't, the variable names or the password are wrong;
restart the server after editing `.env.local` (Next only reads env files at
boot).

Production:

```bash
npm run build && npm start
```

---

## 4. Send your first campaign

1. **Lists** → create a list, paste contacts in whatever format you have.
   `Ada <ada@example.com>, grace@example.com` and one-per-line both work.
   Anything unreadable is reported back instead of silently dropped.
2. **Campaigns → New campaign** → write it, use `{{name}}` to personalise, hit
   **Send a test** to yourself first.
3. Open the test on your phone. The dashboard updates within ~10 seconds.
4. **Send to list** when it looks right.

### Merge tags

| Tag | Becomes |
| --- | --- |
| `{{name}}`           | The contact's name, or the local part of their email |
| `{{email}}`          | The recipient's address                        |
| `{{unsubscribe_url}}`| A signed, one-click unsubscribe link           |

Keep the unsubscribe tag in your template — the app adds a `List-Unsubscribe`
header too, which is what Gmail's one-click button uses.

---

## How the tracking works

```
   your campaign
        │
        ▼
 ┌──────────────────────────────────────────────────────┐
 │ one personalised copy PER recipient                   │
 │  • pixel  → <img src="/api/t/o/<token>.gif">          │
 │  • links  → <a href="/api/t/c/<token>?u=<base64url>"> │
 └──────────────────────────────────────────────────────┘
        │                            │
   image loads                   link clicked
        │                            │
        ▼                            ▼
  1×1 GIF served               row in `events`,
  row in `events`,             counters on `sends`,
  counters on `sends`          302 to the real URL
```

Each recipient has one opaque `token` in the `sends` table. Nothing is stored
about a stranger: no cookies, no JS, no fingerprinting — just the token, a
coarse user-agent class, the first IP segment, and timestamps.

### Why open rates look inflated (and what to trust)

- **Gmail** proxies images through Google's servers and often pre-fetches them
  the moment a message lands in the inbox.
- **Apple Mail Privacy Protection** downloads every remote image
  automatically, even if nobody opens the message.
- Some security scanners fetch the pixel while sandboxing links.

So the dashboard shows **unique opens** *and* `human_open_events` (events whose
user agent looks like a person rather than `GoogleImageProxy` or an Apple
privacy relay). **Clicks are the reliable number**: a redirect only fires when
a human actually clicked. The activity feed labels each event
`human` / `proxy` / `bot` so you can read past the noise.

### Sending limits

Gmail caps a free account at ~**500 recipients/day** (2,000 for Workspace) and
messages go out one at a time. For a 200-person list expect a couple of
minutes. If Gmail replies `534-5.7.9` or an `AccountUseOverLimit`, you've hit
the wall for the day — wait, or move the sending domain to a real ESP.

---

## Testing without Gmail

Want to see the full pipeline before you touch your Google account? Point the
app at a local mail catcher such as [Mailpit](https://github.com/axllent/mailpit)
(`docker run -p 1025:1025 -p 8025:8025 axllent/mailpit`) instead of Gmail:

```bash
GMAIL_USER=ari@example.com      # any address — it only fills From:
SMTP_HOST=127.0.0.1
SMTP_PORT=1025
SMTP_SECURE=false
```

Sends then land in Mailpit's UI at `http://localhost:8025`, with the real pixel
and wrapped links in them, so opens and clicks track exactly as they will in
production. Leave `SMTP_*` unset to use Gmail.

## Data, backups, reset

Everything lives in one SQLite file: `data/mailtracker.db` (WAL mode).

```bash
cp data/mailtracker.db backup-$(date +%F).db   # back up
rm -f data/mailtracker.db* && npm run seed     # start over
```

`data/` and `.env.local` are gitignored — never commit either.

> If you `rm data/mailtracker.db*` **while the dev server is running**, it keeps
> writing to the deleted file handle and you'll see stale data. Restart the
> server after wiping the database.
>
> Also avoid `npm run build` with `npm run dev` running — they share `.next` and
> the dev server will throw module errors until you restart it.

---

## Troubleshooting

| Symptom | Cause / fix |
| --- | --- |
| `No Gmail App Passwords option`            | Enable 2-Step Verification first.                                                  |
| `535-5.7.8 Username and Password not accepted` | Wrong/old app password, or you pasted your normal Google password.               |
| Sends fine but zero opens                  | `PUBLIC_BASE_URL` isn't reachable from the reader's device, or images are blocked. |
| Open at "0s", no clicks ever               | Someone clicked a link while the base URL was still `localhost`.                   |
| `500` on `/api/t/...`                      | Server restarted with a different `UNSUBSCRIBE_SECRET`; old links stop resolving.  |
| Dashboard never updates                      | The app must stay running while the recipient opens the mail.                     |
| `npm run dev` won't bind port 3000           | `PORT=3001 npm run dev` — or kill the previous server.                            |
