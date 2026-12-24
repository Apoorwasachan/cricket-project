import { AppError } from "../utils/appError.js";
import { env } from "../config/env.js";

/**
 * Handles requests to routes that do not exist.
 */
export function notFoundHandler(req, res) {
  res.status(404).json({
    error: `Route not found: ${req.method} ${req.originalUrl}`,
  });
}

/**
 * Central Express error handler.
 * Converts known errors (validation, bad JSON, duplicate key, AppError)
 * into clean JSON responses instead of HTML stack traces.
 */
export function errorHandler(err, req, res, next) {
  // Invalid JSON body sent by the client
  if (err instanceof SyntaxError && err.status === 400 && "body" in err) {
    return res.status(400).json({ error: "Invalid JSON in request body" });
  }

  // MongoDB duplicate key error (e.g., email already exists)
  if (err && err.code === 11000) {
    const field = Object.keys(err.keyPattern || {})[0] || "field";
    return res.status(409).json({ error: `Duplicate value for ${field}` });
  }

  // Known application error
  if (err instanceof AppError) {
    return res.status(err.statusCode).json({ error: err.message });
  }

  // Unknown server error
  console.error("Unhandled error:", err);
  const response = { error: "Internal server error" };
  if (env.nodeEnv !== "production") {
    response.details = err.message;
  }
  return res.status(500).json(response);
}
