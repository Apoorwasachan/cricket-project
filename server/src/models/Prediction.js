import mongoose from "mongoose";

/**
 * Prediction (M4: Predictions and leaderboard)
 * Fans pick a runs bucket ("0-5", "6-10", "11+") before an over starts.
 * Scoring: 10 pts exact bucket, 3 pts adjacent bucket, 0 pts otherwise.
 */
const predictionSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      ref: "Match",
      required: true,
      trim: true,
    },
    cycle: {
      type: Number,
      default: 1,
      min: 1,
      required: true,
    },
    userId: {
      type: mongoose.Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    userName: {
      type: String,
      required: true,
      trim: true,
    },
    innings: {
      type: Number,
      enum: [1, 2],
      required: true,
    },
    over: {
      type: Number,
      required: true,
      min: 1,
    },
    bucket: {
      type: String,
      enum: ["0-5", "6-10", "11+"],
      required: true,
    },
    actualRuns: {
      type: Number,
      default: null,
      min: 0,
    },
    points: {
      type: Number,
      enum: [0, 3, 10, null],
      default: null,
    },
    scored: {
      type: Boolean,
      default: false,
      required: true,
    },
  },
  {
    collection: "predictions",
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

// Strictly one prediction per fan per over per match loop
predictionSchema.index(
  { matchId: 1, cycle: 1, userId: 1, innings: 1, over: 1 },
  { unique: true }
);

// Fast batch scoring when an over finishes
predictionSchema.index({ matchId: 1, cycle: 1, innings: 1, over: 1, scored: 1 });

// Fast leaderboard aggregation
predictionSchema.index({ matchId: 1, scored: 1, points: -1 });

export const Prediction = mongoose.model("Prediction", predictionSchema);
