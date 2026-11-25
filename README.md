# ReachInbox Email Scheduler

A full-stack email job scheduler: schedule emails through a dashboard or API, and they are sent at the right time using **BullMQ + Redis** delayed jobs (no cron), via fake SMTP (**Ethereal**).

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

## Features

**Backend**
- Schedule emails via API (`POST /api/emails/schedule`), stored in MySQL
- BullMQ delayed jobs, no cron anywhere
- Persistence: scheduled emails survive server/worker restarts, with no duplicates
- Multiple senders (Ethereal accounts)
- Worker concurrency (configurable), minimum delay between sends (configurable)
- Per-sender hourly rate limit using Redis counters, safe across multiple workers
- Rate-limited emails are rescheduled to the next hour (never dropped)
- Live Slack notification when a sender hits its hourly limit (Slack OAuth)
- Retry with backoff when a send fails
- Elasticsearch indexing and fuzzy search over emails
- Bull Board live queue dashboard at `/admin/queues` (login required)

**Frontend**
- Google login, header with name, email, avatar, and logout
- Dashboard with Scheduled and Sent tabs, loading and empty states, error messages
- Compose modal: subject, body, sender, CSV/text leads upload (shows detected email count), start time, delay between emails, hourly limit
- Search box (Elasticsearch, fuzzy)
- Connect Slack button
- Auto refresh every 5 seconds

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
Create tables:
```
npx prisma migrate dev
```

### 3. Ethereal senders
Senders are fake SMTP accounts created automatically by Ethereal, no signup needed:
```
npm run seed
```
`nodemailer.createTestAccount()` caches the account inside one process, so each run creates **one** new sender. Run it 3 times to get 3 senders (the script is idempotent and stops at 3). New Google users automatically get a copy of these senders on first login.

Then index existing emails into Elasticsearch (safe to re-run any time):
```
npm run reindex
```

### 4. Run the backend (two processes)
```
npm run dev       # API server on :4000
npm run worker    # BullMQ worker that sends emails
```

### 5. Frontend
```
cd frontend
npm install
npm run dev       # http://localhost:5173
```

### Google and Slack app setup
- **Google:** Cloud Console, OAuth client (Web). Authorized origin `http://localhost:5173`, redirect URI `http://localhost:4000/api/auth/google/callback`. Add your account as a test user.
- **Slack:** api.slack.com/apps, create an app, add redirect URL `http://localhost:4000/api/slack/callback`, bot scope `incoming-webhook`.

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
1. `POST /api/emails/schedule` takes subject, body, recipients, start time, delay between emails, and hourly limit.
2. For each recipient the API creates an `Email` row (status `SCHEDULED`, `scheduledAt = start + i * delay`) and adds a BullMQ **delayed job** with `delay = scheduledAt - now`.
3. The job id equals the email id, so the same email can never be queued twice.
4. When the delay expires, a worker picks the job up and sends the email.

There is no cron or polling timer anywhere. Redis holds the timers.

### Persistence on restart
- Delayed jobs live in Redis, not in worker memory. Redis runs with `appendonly yes` and a Docker volume.
- If the worker or API stops, jobs stay in Redis. When the worker starts again, overdue jobs are picked up immediately and future jobs still fire at the right time.
- Tested: schedule, stop worker, wait past the send time, restart worker. Every email was sent exactly once.

### Idempotency (no duplicate sends)
Two layers:
1. BullMQ `jobId = emailId` prevents duplicate jobs.
2. Before sending, the worker atomically claims the email in MySQL: `UPDATE ... WHERE id = ? AND status = 'SCHEDULED'` to `PROCESSING`. If zero rows are updated, another worker already has it and this one skips it.

### Concurrency and minimum delay
- `WORKER_CONCURRENCY` (default 5): how many jobs one worker processes in parallel.
- `MIN_DELAY_MS` (default **2000**): BullMQ worker limiter `{ max: 1, duration: MIN_DELAY_MS }`. At most one send starts every 2 seconds. The limiter state is stored in Redis, so it applies across multiple workers too.

### Hourly rate limit
- Counter key in Redis: `rate:<senderId>:<hourWindow>`, incremented with atomic `INCR` (safe with many workers), expires after 2 hours.
- Limit = the hourly limit entered when composing (stored per email), falling back to `MAX_EMAILS_PER_HOUR`.
- If the counter goes over the limit: the slot is given back (`DECR`), the job is moved to the **start of the next hour** with `moveToDelayed`, `scheduledAt` is updated in MySQL, and the job is neither failed nor dropped.
- A Slack message is sent **once per sender per hour** (Redis `SET NX`), so 1000 limited emails do not send 1000 Slack messages.

### Behaviour under load (1000+ emails at the same time)
- One request accepts up to 1000 recipients; each gets its own delayed job.
- The worker processes 5 at a time, with at most one send starting every 2 seconds.
- Once a sender hits its hourly limit, remaining jobs are pushed to the next hour window, and the cycle repeats there.

### Retry
If SMTP fails, the email goes back to `SCHEDULED` and is retried after 30s, then 60s. After 3 attempts it is marked `FAILED` with the error stored (shown as a tooltip on the status badge). A failed send gives its hourly slot back.

### Slack integration
- "Connect Slack" runs a real OAuth flow. The `state` parameter is a signed 10 minute JWT containing the logged-in user id, and the webhook URL is stored on that user.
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
- **MySQL and Elasticsearch writes are not atomic.** Search can briefly lag; `npm run reindex` fixes it.
- **Search returns the top 50 results.**
- **Dashboard polls every 5 seconds** instead of using WebSockets (simpler).
- `npm audit` shows warnings in transitive dev dependencies; not addressed for this assignment.
