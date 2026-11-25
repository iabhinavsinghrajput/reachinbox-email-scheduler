# ReachInbox Email Scheduler

A full-stack email job scheduler. Schedule emails from a dashboard or the API, and they are sent at the right time using **BullMQ + Redis** delayed jobs (no cron anywhere), through fake SMTP (**Ethereal**).

**Demo video:** `https://drive.google.com/file/d/1wtOFhi6eY0-rbSXfm1xlCH5V-hFY8LAl/view`

## Tech stack

| Layer | Tech |
|---|---|
| Backend | Node.js, Express, TypeScript |
| Queue | BullMQ (Redis) |
| Database | MySQL 8 + Prisma ORM |
| Search | Elasticsearch 8 |
| SMTP | Ethereal Email via Nodemailer |
| Auth | Google OAuth, JWT in an httpOnly cookie |
| Notifications | Slack OAuth (incoming webhook) |
| Frontend | React, Vite, TypeScript, Tailwind CSS |
| Infra | Docker Compose (MySQL, Redis, Elasticsearch) |

## Features implemented

### Backend
| Requirement | Status |
|---|---|
| Schedule emails via API (`POST /api/emails/schedule`), stored in MySQL | Done |
| BullMQ delayed jobs, no cron | Done |
| Persistence: scheduled emails survive server/worker restarts, no duplicates | Done |
| Idempotency (an email is never sent twice) | Done |
| Multiple senders (Ethereal accounts) | Done |
| Worker concurrency (configurable) | Done |
| Minimum delay between sends (configurable) | Done |
| Per-sender hourly rate limit, Redis counters, safe across workers | Done |
| Rate-limited emails are moved to the next hour (never dropped) | Done |
| Live Slack message when a sender hits its hourly limit (real Slack OAuth) | Done |
| Slack not connected: no crash; connect later: works without redeploy | Done |
| Retry with backoff when a send fails | Done |
| Elasticsearch indexing and fuzzy search | Done |
| Live BullMQ dashboard (Bull Board) at `/admin/queues` | Done |
| Attachments (images / PDF) sent with the email | Done (extra) |
| Ethereal preview link saved for every sent email | Done (extra) |

### Frontend
| Requirement | Status |
|---|---|
| Real Google login, redirect to dashboard | Done |
| User name, email, avatar and Logout | Done |
| Dashboard with **Scheduled** and **Sent** sections and a **Compose** button | Done |
| Compose page: subject, body, sender, leads upload (CSV/text) with detected email chips, start time (Send Later), delay between emails, hourly limit | Done |
| Scheduled list: email, subject, scheduled time, status | Done |
| Sent list: email, subject, status (sent / failed) | Done |
| Loading states, empty states, error messages | Done |
| Search box (Elasticsearch, fuzzy) | Done |
| Connect Slack button, shows "Slack connected" after connecting | Done |
| Attach images/PDF in Compose, with preview | Done (extra) |
| "Preview" button on sent emails, opens the message in Ethereal | Done (extra) |
| Auto refresh every 5 seconds | Done |

## Setup

### Prerequisites
Node.js 18+, Docker Desktop, Git.

### 1. Start MySQL, Redis, Elasticsearch
```
docker compose up -d
```
MySQL is exposed on host port **3307** (container port 3306), because 3306 is often taken by a local MySQL install.

### 2. Backend
```
cd backend
npm install
```
Create `backend/.env`:
```
DATABASE_URL="mysql://root:rootpass@localhost:3307/scheduler"
PORT=4000
REDIS_HOST=localhost
REDIS_PORT=6379

# Rate limiting and throughput
MAX_EMAILS_PER_HOUR=100
WORKER_CONCURRENCY=5
MIN_DELAY_MS=2000

# Google OAuth
GOOGLE_CLIENT_ID=...
GOOGLE_CLIENT_SECRET=...
GOOGLE_REDIRECT_URI=http://localhost:4000/api/auth/google/callback
FRONTEND_URL=http://localhost:5173
JWT_SECRET=some-long-random-string

# Slack OAuth
SLACK_CLIENT_ID=...
SLACK_CLIENT_SECRET=...
SLACK_REDIRECT_URI=http://localhost:4000/api/slack/callback
```
Create the tables:
```
npx prisma migrate dev
```
On Windows, if `prisma generate` fails with `EPERM ... query_engine-windows.dll.node`, stop the backend and worker first (they lock the file), then run `npx prisma generate`.

### 3. Ethereal senders (fake SMTP)
Ethereal accounts are created automatically, no signup needed:
```
npm run seed
```
`nodemailer.createTestAccount()` caches the account inside one process, so each run creates **one** new sender. Run it 3 times to get 3 senders (the script is idempotent and stops at 3). New Google users automatically get a copy of these senders on first login.

**Where to see the sent mail:** Ethereal does not deliver to real inboxes. Click the **Preview** button on a sent email in the dashboard, or log in at https://ethereal.email/login with the sender's SMTP username and password and open **Messages**. The worker also prints a `Preview URL` for every email.

Then index existing emails into Elasticsearch (safe to re-run any time):
```
npm run reindex
```

### 4. Run the backend (two processes)
```
npm run dev       # API server on :4000
npm run worker    # BullMQ worker that sends emails
```
The worker is a separate process. Without it, emails stay in Scheduled.

### 5. Frontend
```
cd frontend
npm install
npm run dev       # http://localhost:5173
```

### Google and Slack app setup
- **Google:** Cloud Console, OAuth client (Web). Authorized origin `http://localhost:5173`, redirect URI `http://localhost:4000/api/auth/google/callback`. Add your account as a test user.
- **Slack:** api.slack.com/apps, create an app, add redirect URL `http://localhost:4000/api/slack/callback`, bot scope `incoming-webhook`. In the dashboard click **Connect Slack**, pick a channel and allow. The sidebar then shows "Slack connected".

## Architecture

```
React dashboard
      |  REST (cookie auth)
Express API ----> MySQL (source of truth: every email + status)
      |   \----> Elasticsearch (search copy)
      v
 BullMQ queue (Redis)  <---- delayed jobs, rate-limit counters, limiter
      |
 Worker(s) ----> Ethereal SMTP
      |
      +---------> Slack webhook (on hourly limit hit)
```

### How scheduling works
1. `POST /api/emails/schedule` takes subject, body, recipients, start time, delay between emails, hourly limit and optional attachments.
2. For each recipient the API creates an `Email` row (status `SCHEDULED`, `scheduledAt = start + i * delay`) and adds a BullMQ **delayed job** with `delay = scheduledAt - now`.
3. The job id equals the email id, so the same email can never be queued twice.
4. When the delay expires, a worker picks the job up and sends the email.

There is no cron or polling timer anywhere. Redis holds the timers.

### Persistence on restart
- Delayed jobs live in Redis, not in worker memory. Redis runs with `appendonly yes` and a Docker volume.
- If the worker or API stops, jobs stay in Redis. When the worker starts again, overdue jobs are picked up immediately and future jobs still fire at the right time.
- Tested: schedule, stop the backend and worker, restart, and every email is sent exactly once at the right time.

### Idempotency (no duplicate sends)
Two layers:
1. BullMQ `jobId = emailId` prevents duplicate jobs.
2. Before sending, the worker atomically claims the email in MySQL: `UPDATE ... WHERE id = ? AND status = 'SCHEDULED'` to `PROCESSING`. If zero rows are updated, another worker already has it and this one skips it.

### Concurrency and minimum delay
- `WORKER_CONCURRENCY` (default 5): how many jobs one worker processes in parallel.
- `MIN_DELAY_MS` (default **2000**, i.e. min 2 seconds between sends): BullMQ worker limiter `{ max: 1, duration: MIN_DELAY_MS }`. At most one send starts every 2 seconds. The limiter state is stored in Redis, so it applies across multiple workers too.
- The delay you set in Compose ("Delay between 2 emails") spaces the scheduled times of the recipients on top of this.

### Hourly rate limit
- Counter key in Redis: `rate:<senderId>:<hourWindow>`, incremented with atomic `INCR` (safe with many workers), expires after 2 hours.
- Limit = the hourly limit entered when composing (stored per email), falling back to `MAX_EMAILS_PER_HOUR`.
- If the counter goes over the limit: the slot is given back (`DECR`), the job is moved to the **start of the next hour** with `moveToDelayed`, `scheduledAt` is updated in MySQL, and the job is neither failed nor dropped.
- A Slack message is sent **once per sender per hour** (Redis `SET NX`, key `slack-notified:<senderId>:<hour>`), so 1000 limited emails do not send 1000 Slack messages.

### Behaviour under load (1000+ emails at the same time)
- One request accepts up to 1000 recipients; each gets its own delayed job.
- The worker processes 5 at a time, with at most one send starting every 2 seconds.
- Once a sender hits its hourly limit, remaining jobs are pushed to the next hour window, and the cycle repeats there.

### Retry
If SMTP fails, the email goes back to `SCHEDULED` and is retried after 30s, then 60s. After 3 attempts it is marked `FAILED` with the error stored (shown as a tooltip on the status badge). A failed send gives its hourly slot back.

### Attachments
- Compose accepts up to **5 files, 5 MB in total** (images and PDF). The browser sends them as base64 in the schedule request (server JSON limit 10 MB, total size checked again on the server).
- They are stored **once per schedule** in an `AttachmentGroup` table, and every email of that schedule points to it. A 1000-recipient campaign does not store 1000 copies.
- The worker attaches the files when it calls `sendMail`.

### Slack integration
- "Connect Slack" runs a real OAuth flow. The `state` parameter is a signed 10 minute JWT containing the logged-in user id, and the webhook URL is stored on that user. The API tells the frontend only whether Slack is connected, never the webhook URL.
- Not connected: the worker logs and skips, with no crash. Connect later and notifications start working without a redeploy.

### Search
Every create/update of an email also indexes it in Elasticsearch (fuzzy match on subject, body, recipient, filtered by `userId`). If Elasticsearch is down, sending is not affected; the error is only logged and `npm run reindex` re-syncs.

## Useful scripts (backend)

| Script | Purpose |
|---|---|
| `npm run dev` | API server |
| `npm run worker` | Email worker |
| `npm run seed` | Create one Ethereal sender (run up to 3 times) |
| `npm run reindex` | Re-index all emails in Elasticsearch |
| `npm run test:send` | Send one test email with the first sender |

## Assumptions, shortcuts and trade-offs
- **Fixed-window rate limit** (one counter per sender per UTC hour). A burst can straddle an hour boundary (for example N emails at 10:59 and N at 11:00). A sliding window would be stricter.
- **Counter is per sender and hour**, not per schedule. Two schedules from the same sender share one counter.
- **Order is best effort.** After rate-limit shifts or a restart, overdue jobs wake together and can be processed out of order (concurrency 5).
- **A crash during a send can leave an email in `PROCESSING`.** Production would add a recovery job that resets stale `PROCESSING` rows.
- **SMTP passwords and Slack webhook URLs are stored in plain text.** These are fake Ethereal accounts; a real system would encrypt them.
- **Shared Ethereal senders:** new users get copies of the seeded senders. In a real product users would add their own SMTP accounts.
- **Emails never reach real inboxes.** Ethereal is a fake SMTP service, as the assignment asks. Messages are viewed through the Preview link.
- **No Slack disconnect button.** Slack can be connected (or reconnected to another channel) from the sidebar. Without a connection the alert is simply skipped.
- **Attachments live in MySQL** (JSON, base64) with a 5 MB total limit. A production system would use object storage such as S3.
- **No email detail view.** Rows in the list are not clickable, and star, archive and trash from the Figma are visual only or not implemented.
- **MySQL and Elasticsearch writes are not atomic.** Search can briefly lag; `npm run reindex` fixes it.
- **Search returns the top 50 results.**
- **Dashboard polls every 5 seconds** instead of using WebSockets (simpler).
- `npm audit` shows warnings in transitive dev dependencies; not addressed for this assignment.
