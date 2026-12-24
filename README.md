# Krikbuzz Live

A real-time, mobile-first live cricket match centre with WebSocket replay, over-by-over predictions, moderated fan chat, grounded AI commentary/Q&A, and zero-cost PWA/voice/notification features.

## Tech Stack
- **Frontend (`client/`):** React + Vite + responsive mobile-first CSS, PWA Service Worker (`sw.js`) for offline scorecard caching, Browser Notification API for wicket alerts, and Web Speech API for voice "Ask the match".
- **Backend (`server/`):** Node.js + Express + native WebSockets (`ws`) + MongoDB (`mongoose`).
- **AI / Moderation:** Grounded local engine by default (`LLM_PROVIDER=local`, zero paid APIs required) with optional free-tier support for Gemini, Groq, or OpenRouter.

## Environment Setup
All credentials, ports, URLs, and limits live in `.env`:
- Backend: copy [`server/.env.example`](server/.env.example) → `server/.env` and set `MONGO_URI`, `JWT_SECRET`, and `ADMIN_PASSWORD`.
- Frontend: copy [`client/.env.example`](client/.env.example) → `client/.env`.

### Always-Live `demo` Simulator
In `server/.env`:
```env
AUTO_SIMULATE_DEMO=true
DEMO_MATCH_ID=demo
DEMO_BALL_INTERVAL_MS=3000
```
Admin `POST /api/matches/:id/simulate` also works anytime regardless of `AUTO_SIMULATE_DEMO`.

## Run Locally

### 1. Backend (port `5000`)
```bash
cd server
npm install
npm run dev
```

### 2. Frontend (port `5173`)
```bash
cd client
npm install
npm run dev
```
Open `http://localhost:5173`.

## Test Logins
- **Fan account:** Sign up directly via `POST /api/auth/signup` or the UI **Sign in → Create account** modal (all signups default to `role: "fan"`).
- **Admin account:** Seeded automatically on server startup from `ADMIN_EMAIL` and `ADMIN_PASSWORD` in `server/.env` (default email in `.env.example`: `admin@example.com`).

## Feature Status

| Area | Status | Notes |
|---|---|---|
| M1 Auth & Roles (`fan` / `admin`) | Completed | JWT Bearer auth, server-side role middleware |
| M2 Live Feed & `demo` Simulator | Completed | Atomic `seq`, legal-ball overs & CRR, 3s looping simulator |
| M3 Realtime WS & Reconnect Replay | Completed | `/ws?matchId=<id>&since=<seq>` gap-free replay + backoff |
| M4 Predictions & Leaderboard | Completed | Locked on over start, 1 per fan/over, 10/3/0 scoring |
| M5 Fan Chat, Rate Limit & Moderation | Completed | 5 msgs/10s (`429`), abuse blocked (`422`) |
| M6 AI Commentary & Ask the Match | Completed | Non-blocking 1-line commentary, grounded Q&A + refusals |
| M7 Product Quality & A11y | Completed | Mobile-first UI, skeletons, empty/error states, `aria-live` |
| G1 Multi-instance Redis Pub/Sub | Not enabled | Single-node in-memory rooms (documented in `ARCHITECTURE.md`) |
| G2 AI Innings Summary (3 highlights) | Completed | Broadcasts 3 grounded highlights on innings end |
| Bonus: Wicket Alerts | Completed | Browser Notification API toggle in header |
| Bonus: Offline PWA Scorecard | Completed | `manifest.webmanifest`, `sw.js`, `localStorage` fallback |
| Bonus: Voice "Ask the Match" | Completed | Web Speech API mic input + optional spoken reply |

## API & WebSocket Contract
- `GET /api/health` → `{ "status": "ok" }`
- `POST /api/auth/signup` `{ email, password, name }` → `{ token, user }`
- `POST /api/auth/login` `{ email, password }` → `{ token, user }`
- `GET /api/matches` → `{ matches: [...] }`
- `GET /api/matches/:id/balls?since=<seq>` → `{ balls: [...] }`
- `WS /ws?matchId=<id>&since=<seq>` → JSON `{ "type": "ball", "seq": <int>, ... }`
- `POST /api/matches/:id/predictions` `{ innings, over, bucket }` (`0-5` | `6-10` | `11+`)
- `GET /api/matches/:id/leaderboard` → `{ leaderboard: [...] }`
- `POST /api/matches/:id/chat` `{ text }` (5/10s → `429`, abuse → `422`)
- `POST /api/matches/:id/ask` `{ question }` → `{ "answer": "..." }`
- `POST /api/matches/:id/simulate` (Admin Bearer only) → `{ ball, match }`

## Tests
```bash
cd server
# 1. Unit tests (scorecard math, buckets, moderation, rate limiter, commentary, innings summary)
npm test

# 2. Full API contract test (with server running)
$env:ADMIN_EMAIL="admin@example.com"
$env:ADMIN_PASSWORD="your-admin-password"
npm run test:contract

# 3. 50-client <1s WebSocket fan-out + reconnect replay test (with server running)
npm run test:ws
```

## AI Usage Log
- **Runtime AI (in-app):** Grounded deterministic commentary, innings summary, chat moderation, and MongoDB-backed Q&A with optional free-tier Gemini/Groq/OpenRouter phrasing.
- **Development AI:** Used AI coding assistance for scaffolding, refactoring, test generation, and documentation review; all logic, schemas, and edge cases were verified with unit tests and builds.
