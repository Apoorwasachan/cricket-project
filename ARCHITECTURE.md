# Krikbuzz Live — Architecture

## 1. System Architecture

```mermaid
flowchart LR
  Client["Mobile-First React PWA<br/>(WS client + Offline Cache + Voice Ask + Wicket Alerts)"]
  API["Express REST API<br/>(/api/auth, /api/matches, /predictions, /chat, /ask)"]
  WSHub["Native WebSocket Hub<br/>(/ws?matchId=<id>&since=<seq>)"]
  Sim["Demo Ball Simulator<br/>(3s interval, loops forever)"]
  AI["Grounded AI Engine<br/>(Local or Gemini/Groq/OpenRouter)"]
  DB[("MongoDB<br/>Users, Matches, Counters, Balls, Predictions, ChatMessages")]

  Client <-- "HTTP/JSON (Bearer JWT)" --> API
  Client <-- "WebSocket (live + replay)" --> WSHub
  Sim -->|"recordBall() + lock"| API
  API --> DB
  API -->|"broadcastBall / Chat / Leaderboard"| WSHub
  API -.->|"setImmediate (non-blocking)"| AI
  AI -->|"grounded Q&A & commentary"| DB
  AI -->|"broadcastCommentary / InningsSummary"| WSHub
```

## 2. Data Model (MongoDB / Mongoose)

| Collection | Purpose & Key Fields |
|---|---|
| `users` | Auth & roles: `name`, `email` (unique), `passwordHash` (`select: false`), `role` (`"fan"` \| `"admin"`). |
| `matches` | Match state & live totals: `_id` (`"demo"`), `title`, `teamA`, `teamB`, `cycle`, `currentInnings`, `oversLimit`, `lastSeq`, `totalRuns`, `totalWickets`, `legalBalls`, `battingTeam`, `bowlingTeam`. |
| `counters` | Atomic sequence generator (`_id: "ball_seq:<matchId>"`, `$inc: { seq: 1 }`) guaranteeing gap-free ordering. |
| `balls` | Immutable delivery log: `matchId`, `cycle`, `seq` (unique per match), `innings`, `over`, `ballInOver`, `batter`, `bowler`, `runs`, `extraType`, `extraRuns`, `isLegal`, `isWicket`, `wicketType`, `totalRuns`, `totalWickets`, `legalBalls`, `commentary`. |
| `predictions` | Fan over predictions: `matchId`, `cycle`, `userId`, `innings`, `over`, `bucket` (`"0-5"` \| `"6-10"` \| `"11+"`), `actualRuns`, `points`, `scored`. Unique compound index on `(matchId, cycle, userId, innings, over)`. |
| `chatmessages` | Moderated fan chat per match: `matchId`, `userId`, `userName`, `text`, `createdAt`. |

## 3. Key Design Decisions & Trade-Offs

### Gap-Free Reconnect Replay (`/ws?matchId=<id>&since=<seq>`)
1. When a client connects, `wsHub.js` registers it in the match room with `replaying = true` **before** querying MongoDB.
2. Any live balls emitted while the MongoDB query is in flight are pushed into the client's `queue`.
3. `Ball.find({ matchId, seq: { $gt: since } }).sort({ seq: 1 })` replays all missed deliveries in strict ascending order, updating `lastSentSeq`.
4. The buffered `queue` is then drained, skipping any frame with `seq <= lastSentSeq`, before flipping `replaying = false`.
- **Trade-off:** Simple, zero-gap, zero-duplicate delivery on a single node without requiring an external message broker.

### Non-Blocking Grounded AI & Refusal Guardrails
- **Live Commentary (`M6a`):** Broadcasts the ball over WebSocket immediately, then schedules commentary generation asynchronously via `setImmediate`.
- **Ask the Match (`M6b`):** Aggregates exact batting/bowling/extras/over stats directly from stored MongoDB `balls` for the active `(matchId, cycle)`. Unsupported/future/external queries (e.g., weather, win probability, player age) are explicitly refused.
- **Innings Summary (`G2`):** When an innings ends, computes 3 grounded highlights asynchronously and broadcasts `innings_summary` over WebSocket.
- **Zero-Paid-API Design:** Runs 100% locally with deterministic grounded engines (`LLM_PROVIDER=local`) and optionally upgrades phrasing via free-tier Gemini, Groq, or OpenRouter keys.

### What Breaks First at 100,000 Fans?
1. **Single-node WebSocket memory & event-loop fan-out:** Serializing and writing to 100k sockets on one Node.js process hits OS file-descriptor limits and saturates the event loop. **Fix:** Run multiple stateless WS nodes behind a load balancer and fan out events via Redis Pub/Sub.
2. **Reconnect thundering herd on MongoDB:** If 20k fans reconnect simultaneously after a network blip, `Ball.find({ seq: { $gt: since } })` will overload MongoDB primary. **Fix:** Keep an in-memory ring buffer of the last ~200 balls per match in each WS node and serve reconnects from RAM, backed by MongoDB read replicas.
3. **In-memory chat rate limiter:** `Map<userId, number[]>` only enforces limits per process. **Fix:** Move sliding-window rate limits to Redis (`ZSET` / `INCR` + `EXPIRE`).
