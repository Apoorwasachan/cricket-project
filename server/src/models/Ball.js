import mongoose from "mongoose";

/**
 * Ball (M2, M3, M6)
 * Stores every delivery with a strictly increasing "seq" per match.
 * Single source of truth for scoreboard totals, WebSocket replay,
 * prediction scoring, async commentary, and grounded "Ask the match".
 */
const ballSchema = new mongoose.Schema(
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
    seq: {
      type: Number,
      required: true,
      min: 1,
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
    ballInOver: {
      type: Number,
      required: true,
      min: 0,
      max: 6,
    },
    batter: {
      type: String,
      required: true,
      trim: true,
    },
    bowler: {
      type: String,
      required: true,
      trim: true,
    },
    runs: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    extraType: {
      type: String,
      enum: ["none", "wide", "noball", "bye", "legbye"],
      default: "none",
      required: true,
    },
    extraRuns: {
      type: Number,
      default: 0,
      min: 0,
      required: true,
    },
    isLegal: {
      type: Boolean,
      default: true,
      required: true,
    },
    isWicket: {
      type: Boolean,
      default: false,
      required: true,
    },
    wicketType: {
      type: String,
      default: null,
      trim: true,
    },
    totalRuns: {
      type: Number,
      required: true,
      min: 0,
    },
    totalWickets: {
      type: Number,
      required: true,
      min: 0,
      max: 10,
    },
    legalBalls: {
      type: Number,
      required: true,
      min: 0,
    },
    commentary: {
      type: String,
      default: "",
      trim: true,
    },
  },
  {
    collection: "balls",
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

// Unique sequence per match (powers ordered replay via since=<seq>)
ballSchema.index({ matchId: 1, seq: 1 }, { unique: true });

// Fast over lock check, over run summation, and Q&A queries
ballSchema.index({ matchId: 1, cycle: 1, innings: 1, over: 1 });

export const Ball = mongoose.model("Ball", ballSchema);
