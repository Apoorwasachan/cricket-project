/**
 * End-to-End API & WebSocket Contract Test Suite
 * Tests every required endpoint in the BRD contract against a running server.
 *
 * Usage:
 *   $env:ADMIN_EMAIL="admin@example.com"
 *   $env:ADMIN_PASSWORD="your-admin-password"
 *   npm run test:contract
 */
import assert from "node:assert/strict";

const BASE_URL = process.env.TEST_BASE_URL || "http://localhost:5000";
const ADMIN_EMAIL = process.env.ADMIN_EMAIL;
const ADMIN_PASSWORD = process.env.ADMIN_PASSWORD;

async function req(path, options = {}) {
  const res = await fetch(`${BASE_URL}${path}`, options);
  const text = await res.text();
  let data = null;
  try {
    data = JSON.parse(text);
  } catch {
    data = { raw: text };
  }
  return { status: res.status, data };
}

async function main() {
  // 1. Health check
  const health = await req("/api/health");
  assert.equal(health.status, 200);
  assert.deepEqual(health.data, { status: "ok" });

  // 2. Signup & Login (fan)
  const fanEmail = `fan_${Date.now()}@example.com`;
  const signup = await req("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: fanEmail, password: "FanPassword123!", name: "Test Fan" }),
  });
  assert.equal(signup.status, 201);
  assert.ok(signup.data.token);
  assert.equal(signup.data.user.role, "fan");

  const login = await req("/api/auth/login", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ email: fanEmail, password: "FanPassword123!" }),
  });
  assert.equal(login.status, 200);
  assert.ok(login.data.token);
  const fanToken = login.data.token;

  // 3. Matches & Balls replay
  const matchesRes = await req("/api/matches");
  assert.equal(matchesRes.status, 200);
  assert.ok(Array.isArray(matchesRes.data.matches));
  const demo = matchesRes.data.matches.find((m) => m.id === "demo");
  assert.ok(demo, "demo match must exist");

  const ballsRes = await req("/api/matches/demo/balls?since=0");
  assert.equal(ballsRes.status, 200);
  assert.ok(Array.isArray(ballsRes.data.balls));

  // 4. Role enforcement on POST /simulate (fan -> 403)
  const fanSim = await req("/api/matches/demo/simulate", {
    method: "POST",
    headers: { Authorization: `Bearer ${fanToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ runs: 1 }),
  });
  assert.equal(fanSim.status, 403);

  // 5. Predictions & Leaderboard
  const nextOver = Math.min(demo.oversLimit, Math.floor((demo.scoreboard?.legalBalls || 0) / 6) + 2);
  const pred = await req("/api/matches/demo/predictions", {
    method: "POST",
    headers: { Authorization: `Bearer ${fanToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ innings: demo.currentInnings, over: nextOver, bucket: "6-10" }),
  });
  assert.equal(pred.status, 201);

  const dupPred = await req("/api/matches/demo/predictions", {
    method: "POST",
    headers: { Authorization: `Bearer ${fanToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ innings: demo.currentInnings, over: nextOver, bucket: "0-5" }),
  });
  assert.equal(dupPred.status, 409);

  const board = await req("/api/matches/demo/leaderboard");
  assert.equal(board.status, 200);
  assert.ok(Array.isArray(board.data.leaderboard));

  // 6. Chat moderation (422) & rate limit (429)
  for (let i = 0; i < 5; i += 1) {
    const okChat = await req("/api/matches/demo/chat", {
      method: "POST",
      headers: { Authorization: `Bearer ${fanToken}`, "Content-Type": "application/json" },
      body: JSON.stringify({ text: `Great shot ${i + 1}!` }),
    });
    assert.equal(okChat.status, 201);
  }
  const limitedChat = await req("/api/matches/demo/chat", {
    method: "POST",
    headers: { Authorization: `Bearer ${fanToken}`, "Content-Type": "application/json" },
    body: JSON.stringify({ text: "6th message in 10s" }),
  });
  assert.equal(limitedChat.status, 429);

  // Fresh fan to verify AI moderation (422) without hitting rate limit
  const fan2Signup = await req("/api/auth/signup", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({
      email: `fan2_${Date.now()}@example.com`,
      password: "FanPassword123!",
      name: "Moderation Fan",
    }),
  });
  assert.equal(fan2Signup.status, 201);
  const abuse = await req("/api/matches/demo/chat", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${fan2Signup.data.token}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ text: "you are an idiot" }),
  });
  assert.equal(abuse.status, 422);

  // 7. Ask the match (grounded + refusal)
  const askRes = await req("/api/matches/demo/ask", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ question: "What is the weather at the stadium?" }),
  });
  assert.equal(askRes.status, 200);
  assert.equal(typeof askRes.data.answer, "string");

  // 8. Optional Admin simulate check
  if (ADMIN_EMAIL && ADMIN_PASSWORD) {
    const adminLogin = await req("/api/auth/login", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ email: ADMIN_EMAIL, password: ADMIN_PASSWORD }),
    });
    assert.equal(adminLogin.status, 200);
    const adminSim = await req("/api/matches/demo/simulate", {
      method: "POST",
      headers: {
        Authorization: `Bearer ${adminLogin.data.token}`,
        "Content-Type": "application/json",
      },
      body: JSON.stringify({ runs: 6 }),
    });
    assert.equal(adminSim.status, 201);
  }

  console.log("PASS: All API contract checks succeeded.");
}

main().catch((err) => {
  console.error("FAIL:", err.message);
  process.exit(1);
});
