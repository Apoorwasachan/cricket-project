import { z } from "zod";
import { listChatMessages, postChatMessage } from "../services/chatService.js";

const chatBodySchema = z.object({
  text: z.string().trim().min(1, "Message text is required").max(300, "Message must be 300 characters or fewer"),
});

const chatQuerySchema = z.object({
  limit: z.coerce.number().int().min(1).max(100).default(50),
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
 * GET /api/matches/:id/chat?limit=50
 */
export async function getMatchChat(req, res, next) {
  try {
    const parsedQuery = chatQuerySchema.safeParse(req.query);
    if (!parsedQuery.success) {
      return sendValidationError(res, parsedQuery);
    }

    const messages = await listChatMessages(req.params.id, parsedQuery.data.limit);
    return res.status(200).json({ messages });
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/matches/:id/chat (authenticated, rate-limited 5/10s, moderated 422)
 */
export async function sendMatchChat(req, res, next) {
  try {
    const parsed = chatBodySchema.safeParse(req.body);
    if (!parsed.success) {
      return sendValidationError(res, parsed);
    }

    const message = await postChatMessage({
      matchId: req.params.id,
      user: req.user,
      text: parsed.data.text,
    });

    return res.status(201).json({ message });
  } catch (err) {
    return next(err);
  }
}
