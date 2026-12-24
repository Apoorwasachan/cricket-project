import mongoose from "mongoose";

/**
 * ChatMessage (M5: Fan chat)
 * Stores only moderated, accepted fan messages (blocked abuse returns HTTP 422).
 */
const chatMessageSchema = new mongoose.Schema(
  {
    matchId: {
      type: String,
      ref: "Match",
      required: true,
      trim: true,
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
    text: {
      type: String,
      required: true,
      trim: true,
      minlength: 1,
      maxlength: 300,
    },
  },
  {
    collection: "chat_messages",
    timestamps: { createdAt: true, updatedAt: false },
    versionKey: false,
  }
);

// Fast recent chat history fetch per match
chatMessageSchema.index({ matchId: 1, createdAt: -1 });

export const ChatMessage = mongoose.model("ChatMessage", chatMessageSchema);
