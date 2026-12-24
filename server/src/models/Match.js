import mongoose from "mongoose";

/**
 * Match (M2: Live feed and scoreboard snapshot)
 * _id is a readable string ID such as "demo".
 * "cycle" increments each time the looping demo match restarts,
 * while "lastSeq" keeps increasing forever for reconnecting clients.
 */
const matchSchema = new mongoose.Schema(
  {
    _id: {
      type: String,
      required: true,
      trim: true,
    },
    title: {
      type: String,
      required: true,
      trim: true,
    },
    teamA: {
      type: String,
      required: true,
      trim: true,
    },
    teamB: {
      type: String,
      required: true,
      trim: true,
    },
    status: {
      type: String,
      enum: ["live", "upcoming", "completed"],
      default: "upcoming",
      required: true,
    },
    cycle: {
      type: Number,
      default: 1,
      min: 1,
      required: true,
    },
    currentInnings: {
      type: Number,
      enum: [1, 2],
      default: 1,
      required: true,
    },
    oversLimit: {
      type: Number,
      default: 20,
      min: 1,
      required: true,
    },
    lastSeq: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    totalRuns: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    totalWickets: {
      type: Number,
      default: 0,
      min: 0,
      max: 10,
      required: true,
    },
    legalBalls: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    battingTeam: {
      type: String,
      required: true,
      trim: true,
    },
    bowlingTeam: {
      type: String,
      required: true,
      trim: true,
    },
  },
  {
    collection: "matches",
    timestamps: true,
    versionKey: false,
  }
);

export const Match = mongoose.model("Match", matchSchema);
