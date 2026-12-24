import { ChatMessage } from "../models/index.js";
import { AppError } from "../utils/appError.js";
import { getMatchOrThrow } from "./matchService.js";
import { moderateChatMessageWithAI } from "./moderationService.js";
import { broadcastChat } from "./wsHub.js";

function formatChatMessage(doc) {
  return {
    id: doc._id.toString(),
    matchId: doc.matchId,
    userId: doc.userId.toString(),
    userName: doc.userName,
    text: doc.text,
    createdAt: doc.createdAt,
  };
}

/**
 * Returns the most recent chat messages for a match (oldest to newest for display).
 */
export async function listChatMessages(matchId, limit = 50) {
  await getMatchOrThrow(matchId);

  const safeLimit = Math.min(100, Math.max(1, limit));
  const docs = await ChatMessage.find({ matchId })
    .sort({ createdAt: -1 })
    .limit(safeLimit)
    .lean();

  return docs.reverse().map(formatChatMessage);
}

/**
 * Moderates, persists, and broadcasts a fan chat message.
 * Throws HTTP 422 if moderation blocks the message.
 */
export async function postChatMessage({ matchId, user, text }) {
  await getMatchOrThrow(matchId);

  const moderation = await moderateChatMessageWithAI(text);
  if (!moderation.allowed) {
    throw new AppError(moderation.reason, 422);
  }

  const doc = await ChatMessage.create({
    matchId,
    userId: user.id,
    userName: user.name,
    text: text.trim(),
  });

  const message = formatChatMessage(doc);
  broadcastChat(matchId, message);
  return message;
}
