import { Router } from "express";
import {
  getMatchLeaderboard,
  listMyPredictions,
  submitPrediction,
} from "../controllers/predictionController.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router({ mergeParams: true });

router.post("/:id/predictions", requireAuth, submitPrediction);
router.get("/:id/predictions/me", requireAuth, listMyPredictions);
router.get("/:id/leaderboard", getMatchLeaderboard);

export default router;
