import { Router } from "express";
import { getMatchChat, sendMatchChat } from "../controllers/chatController.js";
import { requireAuth } from "../middleware/auth.js";
import { chatRateLimiter } from "../middleware/rateLimit.js";

const router = Router({ mergeParams: true });

router.get("/:id/chat", getMatchChat);
router.post("/:id/chat", requireAuth, chatRateLimiter, sendMatchChat);

export default router;
