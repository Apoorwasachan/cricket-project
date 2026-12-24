import mongoose from "mongoose";

/**
 * Counter (M2 / M3)
 * Generates gap-free, strictly increasing ball sequence numbers (seq) per match.
 * _id format: "ball_seq:<matchId>"
 */
const counterSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
      trim: true,
    },
    seq: {
      type: Number,
      required: true,
      default: 0,
      min: 0,
    },
  },
  {
    collection: "counters",
    versionKey: false,
  }
);

export const Counter = mongoose.model("Counter", counterSchema);
