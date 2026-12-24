import dotenv from "dotenv";

// Load variables strictly from server/.env
dotenv.config();

/**
 * Reads a required environment variable and fails fast if missing.
 * No credentials, URLs, or API values are hardcoded in source code.
 */
function requireEnv(key) {
  const value = process.env[key];
  if (value === undefined || value.trim() === "") {
    throw new Error(`Missing required environment variable: ${key} (check server/.env)`);
  }
  return value.trim();
}

/**
 * Reads a required positive integer environment variable.
 */
function requirePositiveInt(key) {
  const raw = requireEnv(key);
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Environment variable ${key} must be a positive integer (got "${raw}")`);
  }
  return parsed;
}

/**
 * Reads an optional environment variable (empty string if unset).
 */
function optionalEnv(key) {
  const value = process.env[key];
  return value ? value.trim() : "";
}

/**
 * Reads an optional positive integer environment variable with a default.
 */
function optionalPositiveInt(key, defaultValue) {
  const raw = process.env[key];
  if (raw === undefined || raw.trim() === "") {
    return defaultValue;
  }
  const parsed = Number(raw);
  if (!Number.isInteger(parsed) || parsed <= 0) {
    throw new Error(`Environment variable ${key} must be a positive integer (got "${raw}")`);
  }
  return parsed;
}

/**
 * Reads an optional boolean environment variable.
 */
function optionalBoolean(key, defaultValue = false) {
  const value = process.env[key];
  if (value === undefined || value.trim() === "") {
    return defaultValue;
  }
  return value.trim().toLowerCase() === "true";
}

export const env = {
  nodeEnv: requireEnv("NODE_ENV"),
  port: requirePositiveInt("PORT"),
  corsOrigin: requireEnv("CORS_ORIGIN"),

  mongo: {
    uri: requireEnv("MONGO_URI"),
    dbName: requireEnv("MONGO_DB_NAME"),
  },

  auth: {
    jwtSecret: requireEnv("JWT_SECRET"),
    jwtExpiresIn: requireEnv("JWT_EXPIRES_IN"),
    adminName: requireEnv("ADMIN_NAME"),
    adminEmail: requireEnv("ADMIN_EMAIL"),
    adminPassword: requireEnv("ADMIN_PASSWORD"),
    googleClientId: optionalEnv("GOOGLE_CLIENT_ID"),
    googleClientSecret: optionalEnv("GOOGLE_CLIENT_SECRET"),
  },

  simulator: {
    autoStart: optionalBoolean("AUTO_SIMULATE_DEMO", false),
    demoMatchId: requireEnv("DEMO_MATCH_ID"),
    ballIntervalMs: requirePositiveInt("DEMO_BALL_INTERVAL_MS"),
  },

  ws: {
    path: requireEnv("WS_PATH"),
    heartbeatMs: requirePositiveInt("WS_HEARTBEAT_MS"),
  },

  chat: {
    rateLimitMax: requirePositiveInt("CHAT_RATE_LIMIT_MAX"),
    rateLimitWindowMs: requirePositiveInt("CHAT_RATE_LIMIT_WINDOW_MS"),
  },

  ai: {
    serviceUrl: requireEnv("AI_SERVICE_URL"),
    internalApiKey: requireEnv("INTERNAL_API_KEY"),
    llmProvider: requireEnv("LLM_PROVIDER").toLowerCase(),
    llmApiKey: optionalEnv("LLM_API_KEY"),
    llmModel: optionalEnv("LLM_MODEL"),
    llmBaseUrl: optionalEnv("LLM_BASE_URL"),
    llmTimeoutMs: optionalPositiveInt("LLM_TIMEOUT_MS", 6000),
  },
};
