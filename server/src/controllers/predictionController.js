import { z } from "zod";
import {
  PREDICTION_BUCKETS,
  createPrediction,
  getLeaderboard,
  getMyPredictions,
} from "../services/predictionService.js";

const predictionBodySchema = z.object({
  innings: z.number().int().min(1).max(2),
  over: z.number().int().min(1),
  bucket: z.enum(PREDICTION_BUCKETS),
});

function sendValidationError(res, parsed) {
  return res.status(400).json({
    error: "Validation failed",
    details: parsed.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  });
}

/**
 * POST /api/matches/:id/predictions (authenticated)
 */
export async function submitPrediction(req, res, next) {
  try {
    const parsed = predictionBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return sendValidationError(res, parsed);
    }

    const prediction = await createPrediction({
      matchId: req.params.id,
      user: req.user,
      ...parsed.data,
    });

    return res.status(201).json({ prediction });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/matches/:id/predictions/me (authenticated)
 */
export async function listMyPredictions(req, res, next) {
  try {
    const predictions = await getMyPredictions(req.params.id, req.user.id);
    return res.status(200).json({ predictions });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/matches/:id/leaderboard (public)
 */
export async function getMatchLeaderboard(req, res, next) {
  try {
    const leaderboard = await getLeaderboard(req.params.id);
    return res.status(200).json({ leaderboard });
  } catch (err) {
    return next(err);
  }
}
