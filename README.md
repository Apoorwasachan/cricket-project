# Krikbuzz Live

A real-time, mobile-first live cricket match centre implementing **M1–M7** from the BRD with **zero paid subscriptions, zero Docker, and zero Redis**.

## Tech Stack
- **Frontend (`client/`):** React + Vite + responsive CSS (mobile bottom tabs / desktop tabs, `aria-live` scoreboard, auto-reconnect WebSocket hook).
- **Backend (`server/`):** Node.js + Express + native WebSockets (`ws`) + MongoDB (`mongoose`).
- **AI / Moderation:** Local grounded commentary, grounded MongoDB-backed Q&A with strict refusal guard, and normalized chat moderation (`HTTP 422`) — zero paid API keys required.

## Environment Setup
All credentials, ports, URLs, and limits live strictly in `.env`:
- Backend: [`server/.env`](server/.env) (copy from [`server/.env.example`](server/.env.example))
- Frontend: [`client/.env`](client/.env) (copy from [`client/.env.example`](client/.env.example))

### Start / Stop the Looping `demo` Ball Simulator
Inside `server/.env`:
```env
# Pause automatic balls while developing/testing
AUTO_SIMULATE_DEMO=false

# Turn on the always-live looping demo match (every 3s)
AUTO_SIMULATE_DEMO=true
```
Save and restart the backend to apply. Admin `POST /api/matches/:id/simulate` works anytime regardless of this setting.

## Run Locally

### 1. Backend (port `5000`)
```powershell
cd "d:\Acciojob assessment\server"
npm install
npm run dev
```

### 2. Frontend (port `5173`)
```powershell
cd "d:\Acciojob assessment\client"
npm install
npm run dev
```
Open `http://localhost:5173`.

## API & WebSocket Contract
- `GET /api/health` → `{ "status": "ok" }`
- `POST /api/auth/signup` `{ email, password, name }` → `{ token, user }` (`role: "fan"`)
- `POST /api/auth/login` `{ email, password }` → `{ token, user }`
- `GET /api/auth/me` (Bearer token) → `{ user }`
- `GET /api/matches` → `{ matches: [...] }`
- `GET /api/matches/:id/balls?since=<seq>` → `{ balls: [...] }`
- `WS /ws?matchId=<id>&since=<seq>` → JSON `{ "type": "ball", "seq": <int>, ... }`
- `POST /api/matches/:id/predictions` (Bearer) `{ innings, over, bucket }` (`0-5` | `6-10` | `11+`)
- `GET /api/matches/:id/leaderboard` → `{ leaderboard: [...] }`
- `POST /api/matches/:id/chat` (Bearer) `{ text }` (max 5/10s → `429`, abuse → `422`)
- `POST /api/matches/:id/ask` `{ question }` → `{ answer: "..." }`
- `POST /api/matches/:id/simulate` (Admin Bearer only) → `{ ball, match }`

## Tests
```powershell
# Unit tests (scorecard math, bucket scoring, moderation, rate limiter, commentary)
cd "d:\Acciojob assessment\server"
npm test

# 50-client <1s WebSocket fan-out + reconnect replay test (with server running)
$env:ADMIN_EMAIL="admin@example.com"
$env:ADMIN_PASSWORD="your-admin-password"
npm run test:ws
```

## Walkthrough Notes
1. **How a reconnecting fan gets missed balls without gaps or duplicates:**
   - Every delivery gets an atomic, strictly increasing `seq` via MongoDB `counters` (`$inc`).
   - On `/ws?matchId=<id>&since=<lastSeq>`, the server registers the socket in the match room with `replaying = true` **before** querying MongoDB, replays all balls with `seq > since` in ascending order, tracks `lastSentSeq`, then drains any live balls buffered during the query skipping duplicates (`seq <= lastSentSeq`).
2. **How AI is prevented from inventing stats:**
   - Commentary (`buildGroundedCommentary`) formats strictly from the single delivery object and runs asynchronously (`setImmediate`) so it never blocks the live feed.
   - "Ask the match" (`answerMatchQuestion`) computes every number directly from stored MongoDB `balls` records for the active `(matchId, cycle)` and explicitly refuses unsupported/future/external questions.
3. **What breaks first at 100,000 fans:**
   - Single-node WebSocket memory, OS file-descriptor limits, and single-threaded JSON fan-out loop (fixed by multiple WS server instances behind a load balancer + Redis pub/sub).
   - Reconnect replay bursts hitting MongoDB primary directly (fixed by an in-memory ring buffer of recent balls + MongoDB read replicas).
   - In-memory rate limiter / room state won't share across nodes (fixed by moving rate limits & pub/sub to Redis).
