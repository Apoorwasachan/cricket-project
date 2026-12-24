import { env } from "../config/env.js";
import { Ball, Counter, Match } from "../models/index.js";
import { AppError } from "../utils/appError.js";
import { scheduleBallCommentary, scheduleInningsSummary } from "./aiService.js";
import { scoreCompletedOver } from "./predictionService.js";
import { formatBall, formatMatchWithScoreboard } from "./scorecardService.js";
import { broadcastBall, broadcastMatch } from "./wsHub.js";

// Simple per-match promise queue so concurrent simulator ticks and
// admin POST /simulate requests never race on totals or ballInOver.
const matchWriteLocks = new Map();

function withMatchLock(matchId, task) {
  const previous = matchWriteLocks.get(matchId) || Promise.resolve();
  const next = previous.catch(() => {}).then(task);
  matchWriteLocks.set(matchId, next);
  return next.finally(() => {
    if (matchWriteLocks.get(matchId) === next) {
      matchWriteLocks.delete(matchId);
    }
  });
}

/**
 * Ensures the always-live demo match (id from .env, default "demo") exists.
 * Safe to run on every server startup (idempotent).
 */
export async function seedDemoMatch() {
  const demoId = env.simulator.demoMatchId;

  const existing = await Match.findById(demoId).lean();
  if (existing) {
    return existing;
  }

  const demoMatch = await Match.create({
    _id: demoId,
    title: "IND vs AUS",
    teamA: "IND",
    teamB: "AUS",
    status: "live",
    cycle: 1,
    currentInnings: 1,
    oversLimit: 20,
    lastSeq: 0,
    totalRuns: 0,
    totalWickets: 0,
    legalBalls: 0,
    battingTeam: "IND",
    bowlingTeam: "AUS",
  });

  await Counter.findByIdAndUpdate(
    `ball_seq:${demoId}`,
    { $setOnInsert: { seq: 0 } },
    { upsert: true }
  );

  console.log(`Seeded live demo match: ${demoId}`);
  return demoMatch;
}

/**
 * Returns all matches with their current computed scoreboard.
 */
export async function listMatches() {
  const matches = await Match.find().sort({ _id: 1 }).lean();
  return matches.map(formatMatchWithScoreboard);
}

/**
 * Returns a single match document or throws 404 if not found.
 */
export async function getMatchOrThrow(matchId) {
  const match = await Match.findById(matchId).lean();
  if (!match) {
    throw new AppError(`Match not found: ${matchId}`, 404);
  }
  return match;
}

/**
 * Returns every ball after `sinceSeq` in ascending sequence order (M2 / M3 replay).
 */
export async function getBallsSince(matchId, sinceSeq = 0) {
  await getMatchOrThrow(matchId);

  const balls = await Ball.find({
    matchId,
    seq: { $gt: sinceSeq },
  })
    .sort({ seq: 1 })
    .lean();

  return balls.map(formatBall);
}

/**
 * Records a single delivery atomically with a strictly increasing seq.
 * Handles legal-ball overs, innings transitions, and infinite looping for demo.
 */
export async function recordBall(matchId, delivery) {
  return withMatchLock(matchId, async () => {
    const match = await Match.findById(matchId);
    if (!match) {
      throw new AppError(`Match not found: ${matchId}`, 404);
    }

    const extraType = delivery.extraType || "none";
    const isLegal = extraType !== "wide" && extraType !== "noball";

    let runs = delivery.runs ?? 0;
    let extraRuns = delivery.extraRuns ?? 0;

    if (extraType === "none") {
      extraRuns = 0;
    } else if (extraType === "wide" || extraType === "bye" || extraType === "legbye") {
      runs = 0;
      extraRuns = extraRuns > 0 ? extraRuns : 1;
    } else if (extraType === "noball") {
      extraRuns = extraRuns > 0 ? extraRuns : 1;
    }

    const isWicket = Boolean(delivery.isWicket);
    const wicketType = isWicket ? delivery.wicketType || "caught" : null;

    // 1. Atomic gap-free sequence number per match
    const counter = await Counter.findByIdAndUpdate(
      `ball_seq:${matchId}`,
      { $inc: { seq: 1 } },
      { upsert: true, new: true }
    );
    const seq = counter.seq;

    // 2. Calculate cricket delivery position & updated totals
    const prevLegalBalls = match.legalBalls;
    const over = Math.floor(prevLegalBalls / 6) + 1;
    const newLegalBalls = prevLegalBalls + (isLegal ? 1 : 0);
    const ballInOver = isLegal ? (newLegalBalls % 6 === 0 ? 6 : newLegalBalls % 6) : 0;

    const totalRuns = match.totalRuns + runs + extraRuns;
    const totalWickets = Math.min(10, match.totalWickets + (isWicket ? 1 : 0));

    // 3. Save the ball with snapshot totals right after this delivery
    const ballDoc = await Ball.create({
      matchId,
      cycle: match.cycle,
      seq,
      innings: match.currentInnings,
      over,
      ballInOver,
      batter: delivery.batter,
      bowler: delivery.bowler,
      runs,
      extraType,
      extraRuns,
      isLegal,
      isWicket,
      wicketType,
      totalRuns,
      totalWickets,
      legalBalls: newLegalBalls,
      commentary: "",
    });

    const currentCycle = match.cycle;
    const currentInnings = match.currentInnings;
    const prevBattingTeam = match.battingTeam;
    const prevBowlingTeam = match.bowlingTeam;

    // 4. Advance match state (transition innings or loop demo forever)
    const maxBalls = match.oversLimit * 6;
    const inningsEnded = totalWickets >= 10 || newLegalBalls >= maxBalls;
    const overCompleted = (isLegal && ballInOver === 6) || inningsEnded;

    match.lastSeq = seq;

    if (inningsEnded) {
      if (match.currentInnings === 1) {
        // Move to Innings 2
        match.currentInnings = 2;
        match.battingTeam = match.teamB;
        match.bowlingTeam = match.teamA;
      } else {
        // Loop forever: start a new cycle while keeping seq increasing
        match.cycle += 1;
        match.currentInnings = 1;
        match.battingTeam = match.teamA;
        match.bowlingTeam = match.teamB;
      }
      match.totalRuns = 0;
      match.totalWickets = 0;
      match.legalBalls = 0;
    } else {
      match.totalRuns = totalRuns;
      match.totalWickets = totalWickets;
      match.legalBalls = newLegalBalls;
    }

    match.status = "live";
    await match.save();

    const formattedBall = formatBall(ballDoc);
    const formattedMatch = formatMatchWithScoreboard(match);

    // M3: Broadcast live ball immediately (never wait for AI commentary)
    broadcastBall(formattedBall);
    if (inningsEnded) {
      broadcastMatch(matchId, formattedMatch);
      scheduleInningsSummary(matchId, currentCycle, currentInnings, {
        title: match.title,
        battingTeam: prevBattingTeam,
        bowlingTeam: prevBowlingTeam,
      });
    }

    // M6(a): Generate 1-line AI commentary asynchronously (non-blocking)
    scheduleBallCommentary(formattedBall);

    // M4: Score predictions when an over completes
    if (overCompleted) {
      scoreCompletedOver(matchId, currentCycle, currentInnings, over).catch((err) => {
        console.error(`[Prediction scoring] failed for ${matchId} ov ${over}:`, err.message);
      });
    }

    return {
      ball: formattedBall,
      match: formattedMatch,
    };
  });
}
