import { Ball, Match, Prediction } from "../models/index.js";
import { AppError } from "../utils/appError.js";
import { broadcastLeaderboard } from "./wsHub.js";

async function getMatchOrThrow(matchId) {
  const match = await Match.findById(matchId).lean();
  if (!match) {
    throw new AppError(`Match not found: ${matchId}`, 404);
  }
  return match;
}

export const PREDICTION_BUCKETS = ["0-5", "6-10", "11+"];

/**
 * Maps total runs scored in an over to its prediction bucket.
 */
export function getBucketForRuns(runs) {
  if (runs <= 5) return "0-5";
  if (runs <= 10) return "6-10";
  return "11+";
}

/**
 * Scores a prediction against the actual bucket:
 * - 10 points for exact bucket match
 * - 3 points for the adjacent bucket
 * - 0 points otherwise
 */
export function calculatePredictionPoints(predictedBucket, actualBucket) {
  const predictedIdx = PREDICTION_BUCKETS.indexOf(predictedBucket);
  const actualIdx = PREDICTION_BUCKETS.indexOf(actualBucket);
  if (predictedIdx === -1 || actualIdx === -1) return 0;

  const distance = Math.abs(predictedIdx - actualIdx);
  if (distance === 0) return 10;
  if (distance === 1) return 3;
  return 0;
}

function formatPrediction(doc) {
  return {
    id: doc._id.toString(),
    matchId: doc.matchId,
    cycle: doc.cycle,
    userId: doc.userId.toString(),
    userName: doc.userName,
    innings: doc.innings,
    over: doc.over,
    bucket: doc.bucket,
    actualRuns: doc.actualRuns,
    points: doc.points,
    scored: doc.scored,
    createdAt: doc.createdAt,
  };
}

/**
 * Places a prediction for an upcoming over.
 * Enforces: over not yet started (lock), and 1 prediction per fan per over (unique DB index).
 */
export async function createPrediction({ matchId, user, innings, over, bucket }) {
  const match = await getMatchOrThrow(matchId);

  if (over > match.oversLimit) {
    throw new AppError(`Over must be between 1 and ${match.oversLimit}`, 400);
  }

  if (innings < match.currentInnings) {
    throw new AppError(`Innings ${innings} has already ended — predictions are locked`, 409);
  }

  // Lock rule: once ANY ball in (matchId, cycle, innings, over) exists, the over has started
  const overStarted = await Ball.exists({
    matchId,
    cycle: match.cycle,
    innings,
    over,
  });

  if (overStarted) {
    throw new AppError(`Over ${over} (innings ${innings}) has already started — predictions are locked`, 409);
  }

  try {
    const doc = await Prediction.create({
      matchId,
      cycle: match.cycle,
      userId: user.id,
      userName: user.name,
      innings,
      over,
      bucket,
    });
    return formatPrediction(doc);
  } catch (err) {
    if (err && err.code === 11000) {
      throw new AppError(`You have already submitted a prediction for innings ${innings}, over ${over}`, 409);
    }
    throw err;
  }
}

/**
 * Returns the current signed-in user's predictions for a match (latest first).
 */
export async function getMyPredictions(matchId, userId) {
  const match = await getMatchOrThrow(matchId);

  const docs = await Prediction.find({
    matchId,
    cycle: match.cycle,
    userId,
  })
    .sort({ innings: -1, over: -1 })
    .lean();

  return docs.map(formatPrediction);
}

/**
 * Computes the live leaderboard from all scored predictions for a match.
 */
export async function getLeaderboard(matchId) {
  await getMatchOrThrow(matchId);

  const rows = await Prediction.aggregate([
    { $match: { matchId, scored: true } },
    {
      $group: {
        _id: "$userId",
        name: { $first: "$userName" },
        points: { $sum: "$points" },
        exactHits: {
          $sum: { $cond: [{ $eq: ["$points", 10] }, 1, 0] },
        },
        totalPredictions: { $sum: 1 },
      },
    },
    { $sort: { points: -1, exactHits: -1, name: 1 } },
    { $limit: 50 },
  ]);

  return rows.map((row, index) => ({
    rank: index + 1,
    userId: row._id.toString(),
    name: row.name,
    points: row.points,
    exactHits: row.exactHits,
    totalPredictions: row.totalPredictions,
  }));
}

/**
 * Automatically scores all unscored predictions for a completed over
 * and broadcasts the updated leaderboard over WebSocket.
 */
export async function scoreCompletedOver(matchId, cycle, innings, over) {
  const unscored = await Prediction.find({
    matchId,
    cycle,
    innings,
    over,
    scored: false,
  }).lean();

  if (unscored.length === 0) {
    return null;
  }

  const overBalls = await Ball.find({
    matchId,
    cycle,
    innings,
    over,
  }).lean();

  const actualRuns = overBalls.reduce(
    (sum, b) => sum + (b.runs || 0) + (b.extraRuns || 0),
    0
  );
  const actualBucket = getBucketForRuns(actualRuns);

  const operations = unscored.map((pred) => ({
    updateOne: {
      filter: { _id: pred._id },
      update: {
        $set: {
          actualRuns,
          points: calculatePredictionPoints(pred.bucket, actualBucket),
          scored: true,
        },
      },
    },
  }));

  await Prediction.bulkWrite(operations);

  const leaderboard = await getLeaderboard(matchId);
  broadcastLeaderboard(matchId, leaderboard);

  return { actualRuns, actualBucket, scoredCount: unscored.length, leaderboard };
}
