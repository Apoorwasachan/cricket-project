import test from "node:test";
import assert from "node:assert/strict";

// Ensure unit tests run cleanly even when server/.env is not present (e.g., CI or fresh clone)
const TEST_ENV_DEFAULTS = {
  NODE_ENV: "test",
  PORT: "5000",
  CORS_ORIGIN: "http://localhost:5173",
  MONGO_URI: "mongodb://127.0.0.1:27017/krikbuzz_live_test",
  MONGO_DB_NAME: "krikbuzz_live_test",
  JWT_SECRET: "unit-test-secret-key",
  JWT_EXPIRES_IN: "1d",
  ADMIN_NAME: "Admin",
  ADMIN_EMAIL: "admin@example.com",
  ADMIN_PASSWORD: "AdminPassword123!",
  AUTO_SIMULATE_DEMO: "false",
  DEMO_MATCH_ID: "demo",
  DEMO_BALL_INTERVAL_MS: "3000",
  WS_PATH: "/ws",
  WS_HEARTBEAT_MS: "25000",
  CHAT_RATE_LIMIT_MAX: "5",
  CHAT_RATE_LIMIT_WINDOW_MS: "10000",
  AI_SERVICE_URL: "http://127.0.0.1:8000",
  INTERNAL_API_KEY: "unit-test-internal-key",
  LLM_PROVIDER: "local",
};

for (const [k, v] of Object.entries(TEST_ENV_DEFAULTS)) {
  if (!process.env[k]) process.env[k] = v;
}

const { calculateRunRate, formatOvers } = await import("../src/services/scorecardService.js");
const {
  calculatePredictionPoints,
  getBucketForRuns,
} = await import("../src/services/predictionService.js");
const { moderateChatMessage } = await import("../src/services/moderationService.js");
const {
  buildGroundedCommentary,
  buildGroundedInningsSummary,
} = await import("../src/services/aiService.js");
const { chatRateLimiter, resetChatRateLimiter } = await import("../src/middleware/rateLimit.js");
const { getLlmStatus, parseLlmJson } = await import("../src/services/llmClient.js");

test("M2: formatOvers counts legal balls only", () => {
  assert.equal(formatOvers(0), "0.0");
  assert.equal(formatOvers(5), "0.5");
  assert.equal(formatOvers(6), "1.0");
  assert.equal(formatOvers(93), "15.3");
});

test("M2: calculateRunRate handles zero legal balls and accurate CRR", () => {
  assert.equal(calculateRunRate(0, 0), "0.00");
  assert.equal(calculateRunRate(9, 6), "9.00");
  assert.equal(calculateRunRate(142, 93), "9.16");
});

test("M4: getBucketForRuns maps 0-5, 6-10, 11+", () => {
  assert.equal(getBucketForRuns(0), "0-5");
  assert.equal(getBucketForRuns(5), "0-5");
  assert.equal(getBucketForRuns(6), "6-10");
  assert.equal(getBucketForRuns(10), "6-10");
  assert.equal(getBucketForRuns(11), "11+");
  assert.equal(getBucketForRuns(24), "11+");
});

test("M4: calculatePredictionPoints awards 10 exact, 3 adjacent, 0 otherwise", () => {
  assert.equal(calculatePredictionPoints("0-5", "0-5"), 10);
  assert.equal(calculatePredictionPoints("6-10", "6-10"), 10);
  assert.equal(calculatePredictionPoints("11+", "11+"), 10);
  assert.equal(calculatePredictionPoints("0-5", "6-10"), 3);
  assert.equal(calculatePredictionPoints("6-10", "11+"), 3);
  assert.equal(calculatePredictionPoints("0-5", "11+"), 0);
  assert.equal(calculatePredictionPoints("11+", "0-5"), 0);
});

test("M5: moderation blocks abuse and allows benign cricket slang", () => {
  assert.equal(moderateChatMessage("What a killer shot by Kohli!").allowed, true);
  assert.equal(moderateChatMessage("Smashed it for six!").allowed, true);
  assert.equal(moderateChatMessage("Attack the stumps now").allowed, true);

  assert.equal(moderateChatMessage("You are an idiot").allowed, false);
  assert.equal(moderateChatMessage("sh1t player").allowed, false);
  assert.equal(moderateChatMessage("go die").allowed, false);
});

test("M5: chatRateLimiter blocks 6th message within 10 seconds with HTTP 429", () => {
  resetChatRateLimiter();

  const runOnce = () => {
    let statusCode = 200;
    let passed = false;
    const req = { user: { id: "user-1" }, ip: "127.0.0.1" };
    const res = {
      set() {},
      status(code) {
        statusCode = code;
        return this;
      },
      json() {
        return this;
      },
    };
    chatRateLimiter(req, res, () => {
      passed = true;
    });
    return { statusCode, passed };
  };

  for (let i = 0; i < 5; i += 1) {
    assert.equal(runOnce().passed, true);
  }
  const sixth = runOnce();
  assert.equal(sixth.passed, false);
  assert.equal(sixth.statusCode, 429);
});

test("M6: buildGroundedCommentary uses only ball fields", () => {
  const line = buildGroundedCommentary({
    over: 1,
    ballInOver: 1,
    isLegal: true,
    batter: "V. Kohli",
    bowler: "M. Starc",
    runs: 4,
    extraType: "none",
    extraRuns: 0,
    isWicket: false,
    scoreboard: { runs: 4, wickets: 0, overs: "0.1" },
  });
  assert.match(line, /FOUR!/);
  assert.match(line, /V\. Kohli/);
  assert.match(line, /M\. Starc/);
  assert.match(line, /4\/0/);
});

test("G2: buildGroundedInningsSummary produces 3 grounded highlights", () => {
  const balls = [
    {
      batter: "V. Kohli",
      bowler: "M. Starc",
      runs: 6,
      extraType: "none",
      extraRuns: 0,
      isLegal: true,
      isWicket: false,
      totalRuns: 6,
      totalWickets: 0,
      legalBalls: 1,
    },
    {
      batter: "V. Kohli",
      bowler: "M. Starc",
      runs: 0,
      extraType: "none",
      extraRuns: 0,
      isLegal: true,
      isWicket: true,
      totalRuns: 6,
      totalWickets: 1,
      legalBalls: 2,
    },
  ];
  const summary = buildGroundedInningsSummary(balls, {
    innings: 1,
    battingTeam: "IND",
    bowlingTeam: "AUS",
  });
  assert.equal(summary.score, "6/1");
  assert.equal(summary.highlights.length, 3);
  assert.match(summary.highlights[0], /6\/1/);
  assert.match(summary.highlights[1], /V\. Kohli/);
  assert.match(summary.highlights[2], /M\. Starc/);
});

test("LLM client: parseLlmJson strips markdown fences and getLlmStatus stays safe", () => {
  const fenced = "```json\n{\"allowed\":false,\"reason\":\"abuse\"}\n```";
  const parsed = parseLlmJson(fenced);
  assert.deepEqual(parsed, { allowed: false, reason: "abuse" });

  const status = getLlmStatus();
  assert.equal(typeof status.provider, "string");
  assert.equal(typeof status.model, "string");
  assert.equal(typeof status.active, "boolean");
});
