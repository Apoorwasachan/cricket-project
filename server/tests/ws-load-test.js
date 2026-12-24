/**
 * M3 Verification Script:
 * - Connects 50 concurrent WebSocket clients to /ws?matchId=<id>&since=<latestSeq>
 * - Triggers a delivery via admin POST /api/matches/<id>/simulate
 * - Asserts all 50 clients receive the ball within < 1000ms
 * - Disconnects 1 client, triggers 3 more balls, reconnects with since=<oldSeq>
 * - Asserts exact ordered replay with zero gaps and zero duplicates
 *
 * Usage:
 *   $env:ADMIN_EMAIL="admin@example.com"
 *   $env:ADMIN_PASSWORD="your-password"
 *   node tests/ws-load-test.js
 */
import WebSocket from "ws";

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:5000";
const WS_URL = BASE_URL.replace(/^http/, "ws");
const MATCH_ID = process.env.TEST_MATCH_ID || "demo";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;
const CLIENT_COUNT = 50;

if (!ADMIN_EMAIL || !ADMIN_PASSWORD) {
  console.error("Set ADMIN_EMAIL and ADMIN_PASSWORD env vars before running ws-load-test.js");
  process.exit(1);
}

async function jsonFetch(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, options);
  const data = await res.json();
  if (!res.ok) throw new Error(`${res.status} ${JSON.stringify(data)}`);
  return data;
}

function openClient(since) {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(`${WS_URL}/ws?matchId=${MATCH_ID}&since=${since}`);
    ws.once("open", () => resolve(ws));
    ws.once("error", reject);
  });
}

async function main() {
  const login = await jsonFetch("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
  });
  const token = login.token;

  const { matches } = await jsonFetch("/api/matches");
  const match = matches.find((m) => m.id === MATCH_ID);
  const startSeq = match ? match.lastSeq : 0;

  console.log(`Opening ${CLIENT_COUNT} WebSocket clients from seq=${startSeq}...`);
  const clients = await Promise.all(
    Array.from({ length: CLIENT_COUNT }, () => openClient(startSeq))
  );

  // Map<seq, Map<clientIdx, timestamp>>
  const receivedBySeq = new Map();

  clients.forEach((ws, idx) => {
    ws.on("message", (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === "ball") {
        if (!receivedBySeq.has(msg.seq)) {
          receivedBySeq.set(msg.seq, new Map());
        }
        const map = receivedBySeq.get(msg.seq);
        if (!map.has(idx)) {
          map.set(idx, Date.now());
        }
      }
    });
  });

  const sentAt = Date.now();
  const simRes = await jsonFetch(`/api/matches/${MATCH_ID}/simulate`, {
    method: "POST",
    headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
    body: JSON.stringify({ runs: 4 }),
  });
  const targetSeq = simRes.ball.seq;

  const deadline = sentAt + 2000;
  while ((receivedBySeq.get(targetSeq)?.size || 0) < CLIENT_COUNT && Date.now() < deadline) {
    await new Promise((r) => setTimeout(r, 15));
  }

  const receivedAt = receivedBySeq.get(targetSeq) || new Map();
  const maxLatency =
    receivedAt.size > 0 ? Math.max(...[...receivedAt.values()].map((t) => t - sentAt)) : Infinity;
  console.log(
    `Fan-out result: ${receivedAt.size}/${CLIENT_COUNT} received seq=${targetSeq} (max latency: ${maxLatency}ms)`
  );

  if (receivedAt.size !== CLIENT_COUNT || maxLatency > 1000) {
    throw new Error(`Fan-out SLA failed: ${receivedAt.size}/${CLIENT_COUNT} in ${maxLatency}ms`);
  }

  // Reconnect replay test
  const oldSeq = targetSeq;
  for (const ws of clients) ws.close();

  const expectedSeqs = [];
  for (let i = 0; i < 3; i += 1) {
    const res = await jsonFetch(`/api/matches/${MATCH_ID}/simulate`, {
      method: "POST",
      headers: { Authorization: `Bearer ${token}`, "Content-Type": "application/json" },
      body: JSON.stringify({ runs: i + 1 }),
    });
    expectedSeqs.push(res.ball.seq);
  }

  const replayWs = await openClient(oldSeq);
  const replayed = [];
  await new Promise((resolve) => {
    replayWs.on("message", (raw) => {
      const msg = JSON.parse(raw.toString());
      if (msg.type === "ball") {
        replayed.push(msg.seq);
        if (replayed.length >= expectedSeqs.length) resolve();
      }
    });
    setTimeout(resolve, 1500);
  });
  replayWs.close();

  console.log(`Replay expected=${JSON.stringify(expectedSeqs)} got=${JSON.stringify(replayed)}`);
  const allPresentInOrder = expectedSeqs.every((seq) => replayed.includes(seq));
  const strictlyIncreasing = replayed.every((seq, i) => i === 0 || seq > replayed[i - 1]);
  if (!allPresentInOrder || !strictlyIncreasing) {
    throw new Error("Reconnect replay mismatch!");
  }

  console.log("PASS: 50-client <1s fan-out and exact reconnect replay verified.");
}

main().catch((err) => {
  console.error("FAIL:", err.message);
  process.exit(1);
});
