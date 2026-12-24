import { env } from "../config/env.js";

const DEFAULT_MODELS = {
  gemini: "gemini-2.0-flash",
  groq: "llama-3.3-70b-versatile",
  openrouter: "meta-llama/llama-3.3-70b-instruct:free",
};

const DEFAULT_BASE_URLS = {
  groq: "https://api.groq.com/openai/v1/chat/completions",
  openrouter: "https://openrouter.ai/api/v1/chat/completions",
};

/**
 * Returns the active provider metadata without ever exposing the API key.
 */
export function getLlmStatus() {
  const provider = env.ai.llmProvider || "local";
  const hasKey = Boolean(env.ai.llmApiKey);
  const supported = provider in DEFAULT_MODELS;
  const active = supported && hasKey;
  const model = active ? env.ai.llmModel || DEFAULT_MODELS[provider] : "grounded-local";

  return { provider: active ? provider : "local", model, active };
}

export function isLlmConfigured() {
  return getLlmStatus().active;
}

/**
 * Calls Google Gemini REST API using native fetch (zero extra npm dependencies).
 */
async function callGemini({ systemPrompt, userPrompt, temperature, maxTokens, jsonMode }) {
  const model = env.ai.llmModel || DEFAULT_MODELS.gemini;
  const baseUrl =
    env.ai.llmBaseUrl ||
    `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`;

  const body = {
    systemInstruction: {
      parts: [{ text: systemPrompt }],
    },
    contents: [
      {
        role: "user",
        parts: [{ text: userPrompt }],
      },
    ],
    generationConfig: {
      temperature,
      maxOutputTokens: maxTokens,
      ...(jsonMode ? { responseMimeType: "application/json" } : {}),
    },
  };

  const response = await fetch(`${baseUrl}?key=${encodeURIComponent(env.ai.llmApiKey)}`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(env.ai.llmTimeoutMs),
  });

  if (!response.ok) {
    throw new Error(`Gemini HTTP ${response.status}`);
  }

  const data = await response.json();
  const text = data?.candidates?.[0]?.content?.parts?.[0]?.text;
  if (!text) {
    throw new Error("Gemini returned empty response");
  }
  return text.trim();
}

/**
 * Calls OpenAI-compatible chat completion APIs (Groq, OpenRouter, etc.).
 */
async function callOpenAiCompatible({
  provider,
  systemPrompt,
  userPrompt,
  temperature,
  maxTokens,
  jsonMode,
}) {
  const model = env.ai.llmModel || DEFAULT_MODELS[provider];
  const url = env.ai.llmBaseUrl || DEFAULT_BASE_URLS[provider];

  const headers = {
    "Content-Type": "application/json",
    Authorization: `Bearer ${env.ai.llmApiKey}`,
  };
  if (provider === "openrouter") {
    headers["X-Title"] = "Krikbuzz Live";
  }

  const body = {
    model,
    temperature,
    max_tokens: maxTokens,
    messages: [
      { role: "system", content: systemPrompt },
      { role: "user", content: userPrompt },
    ],
    ...(jsonMode ? { response_format: { type: "json_object" } } : {}),
  };

  const response = await fetch(url, {
    method: "POST",
    headers,
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(env.ai.llmTimeoutMs),
  });

  if (!response.ok) {
    throw new Error(`${provider} HTTP ${response.status}`);
  }

  const data = await response.json();
  const text = data?.choices?.[0]?.message?.content;
  if (!text) {
    throw new Error(`${provider} returned empty response`);
  }
  return text.trim();
}

/**
 * Unified text completion call across Gemini, Groq, and OpenRouter.
 * Returns null when LLM_PROVIDER=local or LLM_API_KEY is empty.
 */
export async function generateLlmText({
  systemPrompt,
  userPrompt,
  temperature = 0.2,
  maxTokens = 160,
  jsonMode = false,
}) {
  const status = getLlmStatus();
  if (!status.active) {
    return null;
  }

  if (status.provider === "gemini") {
    return callGemini({ systemPrompt, userPrompt, temperature, maxTokens, jsonMode });
  }

  return callOpenAiCompatible({
    provider: status.provider,
    systemPrompt,
    userPrompt,
    temperature,
    maxTokens,
    jsonMode,
  });
}

/**
 * Safely parses JSON returned by an LLM (handles accidental markdown fences).
 */
export function parseLlmJson(rawText) {
  if (!rawText) return null;
  const cleaned = rawText
    .replace(/^```(?:json)?\s*/i, "")
    .replace(/\s*```$/, "")
    .trim();
  return JSON.parse(cleaned);
}
