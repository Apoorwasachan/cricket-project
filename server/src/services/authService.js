import bcrypt from "bcryptjs";
import jwt from "jsonwebtoken";
import { OAuth2Client } from "google-auth-library";
import { env } from "../config/env.js";
import { User } from "../models/User.js";
import { AppError } from "../utils/appError.js";

const SALT_ROUNDS = 10;
const googleClient = env.auth.googleClientId
  ? new OAuth2Client(env.auth.googleClientId)
  : null;

/**
 * Formats a MongoDB user document into a safe public object
 * (never exposes passwordHash).
 */
function formatUser(user) {
  return {
    id: user._id.toString(),
    name: user.name,
    email: user.email,
    role: user.role,
    avatarUrl: user.avatarUrl || "",
    createdAt: user.createdAt,
  };
}

/**
 * Signs a JWT containing the user's id and role.
 * Secret and expiry come strictly from .env.
 */
function signToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), role: user.role },
    env.auth.jwtSecret,
    { expiresIn: env.auth.jwtExpiresIn }
  );
}

/**
 * Registers a new fan account.
 * Security rule: role is ALWAYS hardcoded to "fan" on signup.
 */
export async function signupUser({ name, email, password }) {
  const normalizedEmail = email.toLowerCase().trim();

  const existing = await User.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    throw new AppError("An account with this email already exists", 409);
  }

  const passwordHash = await bcrypt.hash(password, SALT_ROUNDS);

  const user = await User.create({
    name: name.trim(),
    email: normalizedEmail,
    passwordHash,
    role: "fan",
  });

  const token = signToken(user);
  return { token, user: formatUser(user) };
}

/**
 * Authenticates an existing user (fan or admin) by email and password.
 */
export async function loginUser({ email, password }) {
  const normalizedEmail = email.toLowerCase().trim();

  // passwordHash has select: false in User schema, so we opt in explicitly
  const user = await User.findOne({ email: normalizedEmail }).select("+passwordHash");
  if (!user || !user.passwordHash) {
    throw new AppError("Invalid email or password", 401);
  }

  const isMatch = await bcrypt.compare(password, user.passwordHash);
  if (!isMatch) {
    throw new AppError("Invalid email or password", 401);
  }

  const token = signToken(user);
  return { token, user: formatUser(user) };
}

/**
 * Verifies a Google Identity Services ID token and signs in or creates a fan user.
 */
export async function loginWithGoogle(idToken) {
  if (!googleClient || !env.auth.googleClientId) {
    throw new AppError("Google Sign-In is not configured on the server", 503);
  }

  let payload;
  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience: env.auth.googleClientId,
    });
    payload = ticket.getPayload();
  } catch {
    throw new AppError("Invalid Google credential", 401);
  }

  if (!payload || !payload.email || !payload.email_verified) {
    throw new AppError("Google account email must be verified", 401);
  }

  const normalizedEmail = payload.email.toLowerCase().trim();
  let user = await User.findOne({ email: normalizedEmail });

  if (!user) {
    const fallbackName = payload.name?.trim() || normalizedEmail.split("@")[0];
    user = await User.create({
      name: fallbackName.slice(0, 80),
      email: normalizedEmail,
      googleId: payload.sub,
      authProvider: "google",
      avatarUrl: payload.picture || "",
      role: "fan",
    });
  } else {
    let changed = false;
    if (!user.googleId && payload.sub) {
      user.googleId = payload.sub;
      changed = true;
    }
    if (payload.picture && user.avatarUrl !== payload.picture) {
      user.avatarUrl = payload.picture;
      changed = true;
    }
    if (changed) {
      await user.save();
    }
  }

  const token = signToken(user);
  return { token, user: formatUser(user) };
}

/**
 * Ensures the default admin account from .env exists in MongoDB.
 * Safe to run on every server startup (idempotent).
 */
export async function seedAdminUser() {
  const normalizedEmail = env.auth.adminEmail.toLowerCase().trim();

  const existing = await User.findOne({ email: normalizedEmail }).lean();
  if (existing) {
    return existing;
  }

  const passwordHash = await bcrypt.hash(env.auth.adminPassword, SALT_ROUNDS);

  const admin = await User.create({
    name: env.auth.adminName,
    email: normalizedEmail,
    passwordHash,
    role: "admin",
  });

  console.log(`Seeded admin account: ${admin.email}`);
  return admin;
}
