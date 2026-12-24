import { Router } from "express";
import {
  getMatchBalls,
  getMatches,
  simulateMatchBall,
} from "../controllers/matchController.js";
import { requireAuth, requireRole } from "../middleware/auth.js";

const router = Router();

// Public live feed endpoints
router.get("/", getMatches);
router.get("/:id/balls", getMatchBalls);

// Admin-only manual delivery trigger
router.post("/:id/simulate", requireAuth, requireRole("admin"), simulateMatchBall);

export default router;
