import { z } from "zod";
import { answerMatchQuestion } from "../services/aiService.js";

const askBodySchema = z.object({
  question: z.string().trim().min(2, "Question is required").max(300, "Question is too long"),
});

/**
 * POST /api/matches/:id/ask
 * Exact BRD contract response: { "answer": "..." }
 */
export async function askMatch(req, res, next) {
  try {
    const parsed = askBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return res.status(400).json({
        error: "Validation failed",
        details: parsed.error.issues.map((issue) => ({
          field: issue.path.join("."),
          message: issue.message,
        })),
      });
    }

    const result = await answerMatchQuestion(req.params.id, parsed.data.question);
    return res.status(200).json({ answer: result.answer });
  } catch (err) {
    return next(err);
  }
}
