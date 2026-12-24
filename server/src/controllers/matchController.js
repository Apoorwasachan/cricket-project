import { z } from "zod";
import { getBallsSince, listMatches } from "../services/matchService.js";
import { simulateOneBall } from "../services/simulatorService.js";

const sinceQuerySchema = z.object({
  since: z.coerce.number().int().min(0, "since must be a non-negative integer").default(0),
});

const simulateBodySchema = z
  .object({
    batter: z.string().trim().min(1).max(80).optional(),
    bowler: z.string().trim().min(1).max(80).optional(),
    runs: z.number().int().min(0).max(6).optional(),
    extraType: z.enum(["none", "wide", "noball", "bye", "legbye"]).optional(),
    extraRuns: z.number().int().min(0).max(5).optional(),
    isWicket: z.boolean().optional(),
    wicketType: z.string().trim().min(1).max(40).optional(),
  })
  .strict();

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
 * GET /api/matches
 */
export async function getMatches(req, res, next) {
  try {
    const matches = await listMatches();
    return res.status(200).json({ matches });
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/matches/:id/balls?since=<seq>
 */
export async function getMatchBalls(req, res, next) {
  try {
    const parsedQuery = sinceQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      return sendValidationError(res, parsedQuery);
    }

    const balls = await getBallsSince(req.params.id, parsedQuery.data.since);
    return res.status(200).json({ balls });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/matches/:id/simulate (admin only)
 */
export async function simulateMatchBall(req, res, next) {
  try {
    const body = req.body && typeof req.body === "object" ? req.body : {};
    const parsedBody = simulateBodySchema.safeParse(body);
    if (!parsedBody.success) {
      return sendValidationError(res, parsedBody);
    }

    const result = await simulateOneBall(req.params.id, parsedBody.data);
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}
