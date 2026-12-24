import { env } from "../config/env.js";
import { getMatchOrThrow, recordBall } from "./matchService.js";

// Preset lineups for realistic simulated deliveries (no third-party API needed)
const SQUADS = {
  IND: {
    batters: ["R. Sharma", "Y. Jaiswal", "V. Kohli", "S. Yadav", "H. Pandya", "R. Pant"],
    bowlers: ["J. Bumrah", "M. Siraj", "A. Singh", "K. Yadav", "R. Jadeja"],
  },
  AUS: {
    batters: ["T. Head", "M. Marsh", "S. Smith", "G. Maxwell", "J. Inglis", "M. Stoinis"],
    bowlers: ["M. Starc", "P. Cummins", "J. Hazlewood", "A. Zampa", "G. Maxwell"],
  },
};

const WICKET_TYPES = ["caught", "bowled", "lbw", "run out", "stumped"];

let demoTimer = null;
let tickInFlight = false;

function pickRandom(list) {
  return list[Math.floor(Math.random() * list.length)];
}

/**
 * Generates a realistic cricket delivery outcome using match state.
 */
function buildRandomDelivery(match) {
  const battingSquad = SQUADS[match.battingTeam] || SQUADS.IND;
  const bowlingSquad = SQUADS[match.bowlingTeam] || SQUADS.AUS;

  const overIndex = Math.floor(match.legalBalls / 6);
  const batterIndex = (match.totalWickets + overIndex) % battingSquad.batters.length;
  const bowlerIndex = overIndex % bowlingSquad.bowlers.length;

  const batter = battingSquad.batters[batterIndex];
  const bowler = bowlingSquad.bowlers[bowlerIndex];

  const roll = Math.random();

  if (roll < 0.24) return { batter, bowler, runs: 0, extraType: "none", extraRuns: 0, isWicket: false };
  if (roll < 0.56) return { batter, bowler, runs: 1, extraType: "none", extraRuns: 0, isWicket: false };
  if (roll < 0.68) return { batter, bowler, runs: 2, extraType: "none", extraRuns: 0, isWicket: false };
  if (roll < 0.71) return { batter, bowler, runs: 3, extraType: "none", extraRuns: 0, isWicket: false };
  if (roll < 0.82) return { batter, bowler, runs: 4, extraType: "none", extraRuns: 0, isWicket: false };
  if (roll < 0.89) return { batter, bowler, runs: 6, extraType: "none", extraRuns: 0, isWicket: false };
  if (roll < 0.93) return { batter, bowler, runs: 0, extraType: "wide", extraRuns: 1, isWicket: false };
  if (roll < 0.96) return { batter, bowler, runs: 1, extraType: "noball", extraRuns: 1, isWicket: false };

  return {
    batter,
    bowler,
    runs: 0,
    extraType: "none",
    extraRuns: 0,
    isWicket: true,
    wicketType: pickRandom(WICKET_TYPES),
  };
}

/**
 * Simulates one ball for any match.
 * Optional overrides allow admins/tests to trigger specific outcomes (e.g., wide, 6, wicket).
 */
export async function simulateOneBall(matchId, overrides = {}) {
  const match = await getMatchOrThrow(matchId);
  const baseDelivery = buildRandomDelivery(match);

  const delivery = {
    ...baseDelivery,
    ...overrides,
  };

  // If the caller explicitly sets an extraType without extraRuns, ensure clean defaults
  if (overrides.extraType && overrides.extraType !== "none" && overrides.extraRuns === undefined) {
    delivery.extraRuns = 1;
  }
  if (overrides.isWicket && !overrides.wicketType) {
    delivery.wicketType = "caught";
  }

  return recordBall(matchId, delivery);
}

/**
 * Starts the background ball simulator for the always-live demo match.
 * Interval and match ID come strictly from .env.
 */
export function startDemoSimulator() {
  if (demoTimer) {
    return;
  }

  const { demoMatchId, ballIntervalMs } = env.simulator;

  demoTimer = setInterval(async () => {
    if (tickInFlight) {
      return;
    }

    tickInFlight = true;
    try {
      const { ball } = await simulateOneBall(demoMatchId);
      const outcome = ball.isWicket
        ? "WICKET"
        : ball.extraType !== "none"
          ? `${ball.extraType.toUpperCase()}+${ball.extraRuns}`
          : `${ball.runs}`;
      console.log(
        `[SIM ${demoMatchId}] seq=${ball.seq} inn=${ball.innings} ov=${ball.scoreboard.overs} ${outcome} (${ball.scoreboard.runs}/${ball.scoreboard.wickets})`
      );
    } catch (err) {
      console.error(`[SIM ${demoMatchId}] failed to generate ball:`, err.message);
    } finally {
      tickInFlight = false;
    }
  }, ballIntervalMs);

  console.log(`Demo simulator started for "${demoMatchId}" (every ${ballIntervalMs}ms)`);
}

/**
 * Stops the background demo simulator cleanly on server shutdown.
 */
export function stopDemoSimulator() {
  if (demoTimer) {
    clearInterval(demoTimer);
    demoTimer = null;
    console.log("Demo simulator stopped");
  }
}
