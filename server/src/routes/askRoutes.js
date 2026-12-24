import { Router } from "express";
import { askMatch } from "../controllers/askController.js";

const router = Router({ mergeParams: true });

router.post("/:id/ask", askMatch);

export default router;
