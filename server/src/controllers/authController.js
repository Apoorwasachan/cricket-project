import { z } from "zod";
import { loginUser, loginWithGoogle, signupUser } from "../services/authService.js";

const signupSchema = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80, "Name is too long"),
  email: z.string().trim().email("Please provide a valid email address"),
  password: z.string().min(6, "Password must be at least 6 characters").max(100, "Password is too long"),
});

const loginSchema = z.object({
  email: z.string().trim().email("Please provide a valid email address"),
  password: z.string().min(1, "Password is required"),
});

const googleSchema = z.object({
  credential: z.string().min(10, "Google credential is required"),
});

/**
 * Formats the first Zod validation error into a clean 400 response.
 */
function handleValidationError(res, parsed) {
  return res.status(400).json({
    error: "Validation failed",
    details: parsed.error.issues.map((issue) => ({
      field: issue.path.join("."),
      message: issue.message,
    })),
  });
}

/**
 * POST /api/auth/signup
 */
export async function signup(req, res, next) {
  try {
    const parsed = signupSchema.safeParse(req.body);
    if (!parsed.success) {
      return handleValidationError(res, parsed);
    }

    const result = await signupUser(parsed.data);
    return res.status(201).json(result);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/login
 */
export async function login(req, res, next) {
  try {
    const parsed = loginSchema.safeParse(req.body);
    if (!parsed.success) {
      return handleValidationError(res, parsed);
    }

    const result = await loginUser(parsed.data);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

/**
 * POST /api/auth/google
 */
export async function googleAuth(req, res, next) {
  try {
    const parsed = googleSchema.safeParse(req.body);
    if (!parsed.success) {
      return handleValidationError(res, parsed);
    }

    const result = await loginWithGoogle(parsed.data.credential);
    return res.status(200).json(result);
  } catch (err) {
    return next(err);
  }
}

/**
 * GET /api/auth/me (protected — verifies Bearer token and returns current user)
 */
export function getMe(req, res) {
  return res.status(200).json({ user: req.user });
}
