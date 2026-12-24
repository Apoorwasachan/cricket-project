import mongoose from "mongoose";

/**
 * User (M1: Auth and roles)
 * Roles are enforced on the server: "fan" (default on signup) or "admin".
 */
const userSchema = new mongoose.Schema(
  {
    name: {
      type: String,
      required: true,
      trim: true,
      minlength: 2,
      maxlength: 80,
    },
    email: {
      type: String,
      required: true,
      unique: true,
      lowercase: true,
      trim: true,
    },
    passwordHash: {
      type: String,
      required: false,
      select: false,
    },
    googleId: {
      type: String,
      sparse: true,
    },
    authProvider: {
      type: String,
      enum: ["local", "google"],
      default: "local",
    },
    avatarUrl: {
      type: String,
      default: "",
    },
    role: {
      type: String,
      enum: ["fan", "admin"],
      default: "fan",
      required: true,
    },
  },
  {
    collection: "users",
    timestamps: true,
    versionKey: false,
  }
);

export const User = mongoose.model("User", userSchema);
