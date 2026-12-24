import { env } from "../config/env.js";

// Map<userId, number[]> holding message timestamps inside the sliding window
const userMessageTimestamps = new Map();

/**
 * Sliding-window per-user rate limiter for fan chat (M5).
 * Reads limits strictly from .env (default BRD: 5 messages per 10 seconds).
 */
export function chatRateLimiter(req, res, next) {
  const maxMessages = env.chat.rateLimitMax;
  const windowMs = env.chat.rateLimitWindowMs;

  const userId = req.user ? req.user.id : req.ip;
  const now = Date.now();
  const windowStart = now - windowMs;

  const existing = userMessageTimestamps.get(userId) || [];
  const recent = existing.filter((timestamp) => timestamp > windowStart);

  if (recent.length >= maxMessages) {
    const oldestInWindow = recent[0];
    const retryAfterMs = Math.max(100, oldestInWindow + windowMs - now);
    res.set("Retry-After", String(Math.ceil(retryAfterMs / 1000)));
    return res.status(429).json({
      error: `Rate limit exceeded: max ${maxMessages} messages per ${windowMs / 1000} seconds`,
      retryAfterMs,
    });
  }

  recent.push(now);
  userMessageTimestamps.set(userId, recent);
  return next();
}

/**
 * Helper used by unit tests to reset limiter state cleanly.
 */
export function resetChatRateLimiter() {
  userMessageTimestamps.clear();
}
