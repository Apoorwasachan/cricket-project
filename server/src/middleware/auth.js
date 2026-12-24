import jwt from "jsonwebtoken";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { AppError } from "../utils/appError.js";

/**
 * Middleware: verifies the Bearer JWT token in the Authorization header.
 * Attaches the authenticated user (without passwordHash) to req.user.
 */
export async function requireAuth(req, res, next) {
  try {
    const authHeader = req.headers.authorization || "";
    const [scheme, token] = authHeader.split(" ");

    if (scheme !== "Bearer" || !token) {
      return next(new AppError("Authorization Bearer token is required", 401));
    }

    let payload;
    try {
      payload = jwt.verify(token, env.auth.jwtSecret);
    } catch {
      return next(new AppError("Invalid or expired token", 401));
    }

    const user = await User.findById(payload.sub).lean();
    if (!user) {
      return next(new AppError("User account no longer exists", 401));
    }

    req.user = {
      id: user._id.toString(),
      name: user.name,
      email: user.email,
      role: user.role,
      avatarUrl: user.avatarUrl || "",
    };

    return next();
  } catch (err) {
    return next(err);
  }
}

/**
 * Middleware factory: enforces server-side role checks (e.g., "admin").
 * Always use after requireAuth.
 */
export function requireRole(...allowedRoles) {
  return (req, res, next) => {
    if (!req.user) {
      return next(new AppError("Authentication required", 401));
    }

    if (!allowedRoles.includes(req.user.role)) {
      return next(new AppError("Forbidden: insufficient role permissions", 403));
    }

    return next();
  };
}
