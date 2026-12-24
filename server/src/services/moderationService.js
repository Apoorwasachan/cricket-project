import { generateLlmText, isLlmConfigured, parseLlmJson } from "./llmClient.js";

/**
 * Local + optional LLM moderation filter (M5).
 * Local layer catches obvious abuse in <1ms; when LLM_PROVIDER + LLM_API_KEY
 * are set in server/.env, an LLM checks for subtle harassment or hate speech
 * while allowing benign cricket slang ("killer shot", "smashed it", "attack").
 */

const BLOCKED_WORDS = [
  "idiot",
  "stupid",
  "moron",
  "dumbass",
  "loser",
  "bastard",
  "bitch",
  "asshole",
  "fuck",
  "fucking",
  "fucker",
  "shit",
  "bullshit",
  "dick",
  "cunt",
  "whore",
  "slut",
  "chutiya",
  "madarchod",
  "behenchod",
  "bhenchod",
  "mc",
  "bc",
  "harami",
  "kamina",
  "gandu",
  "nigga",
  "nigger",
  "faggot",
  "retard",
];

const BLOCKED_PHRASES = [
  /\bkill\s+your\s*self\b/i,
  /\bgo\s+die\b/i,
  /\bi\s+will\s+kill\s+you\b/i,
  /\bhate\s+you\b/i,
  /\bshut\s+the\s+fuck\s+up\b/i,
  /\byou\s+suck\b/i,
  /\bpiece\s+of\s+shit\b/i,
  /\bgo\s+to\s+hell\b/i,
];

function normalizeText(text) {
  return String(text || "")
    .toLowerCase()
    .replace(/[\u200B-\u200D\uFEFF]/g, "")
    .replace(/@/g, "a")
    .replace(/0/g, "o")
    .replace(/1/g, "i")
    .replace(/3/g, "e")
    .replace(/\$/g, "s")
    .replace(/!/g, "i")
    .replace(/(.)\1{2,}/g, "$1$1")
    .replace(/[^a-z0-9\s]/g, " ")
    .replace(/\s+/g, " ")
    .trim();
}

function collapseSpacedWord(text) {
  return text.replace(/\b([a-z])\s+([a-z])\s+([a-z])\s+([a-z])\b/g, "$1$2$3$4");
}

/**
 * Checks whether a chat message is safe to publish.
 * Returns { allowed: true } or { allowed: false, reason }.
 */
export function moderateChatMessage(text) {
  const normalized = collapseSpacedWord(normalizeText(text));

  if (!normalized) {
    return { allowed: false, reason: "Message cannot be empty" };
  }

  for (const pattern of BLOCKED_PHRASES) {
    if (pattern.test(normalized)) {
      return {
        allowed: false,
        reason: "Message blocked for abusive or threatening language",
      };
    }
  }

  const tokens = normalized.split(" ");
  for (const token of tokens) {
    if (BLOCKED_WORDS.includes(token)) {
      return {
        allowed: false,
        reason: "Message blocked for abusive or offensive language",
      };
    }
  }

  return { allowed: true };
}

/**
 * Two-layer moderation used by chatService:
 * 1. Fast local filter blocks obvious abuse immediately (HTTP 422).
 * 2. Optional LLM filter catches subtle insults, slurs, or coded abuse.
 * If the LLM times out or hits a rate limit, falls back to the local verdict.
 */
export async function moderateChatMessageWithAI(text) {
  const localResult = moderateChatMessage(text);
  if (!localResult.allowed) {
    return localResult;
  }

  if (!isLlmConfigured()) {
    return localResult;
  }

  try {
    const raw = await generateLlmText({
      systemPrompt:
        'You moderate a live cricket fan chat. Respond ONLY with strict JSON: {"allowed": boolean, "reason": string}. Block hate speech, slurs, harassment, sexual abuse, threats, or personal insults. ALLOW enthusiastic cricket slang such as "killer shot", "smashed him", "destroy the stumps", or "what a brutal yorker".',
      userPrompt: `Message: ${JSON.stringify(String(text || "").trim())}`,
      temperature: 0,
      maxTokens: 80,
      jsonMode: true,
    });

    const parsed = parseLlmJson(raw);
    if (parsed && typeof parsed.allowed === "boolean") {
      if (!parsed.allowed) {
        return {
          allowed: false,
          reason: parsed.reason || "Message blocked by moderation policy",
        };
      }
      return { allowed: true };
    }
  } catch (err) {
    console.warn("[AI moderation] falling back to local filter:", err.message);
  }

  return localResult;
}
