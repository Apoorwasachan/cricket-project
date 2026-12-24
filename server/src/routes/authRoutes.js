import { Router } from "express";
import { getMe, login, signup } from "../controllers/authController.js";
import { requireAuth } from "../middleware/auth.js";

const router = Router();

// Public auth routes
router.post("/signup", signup);
router.post("/login", login);

// Protected route to verify Bearer JWT token in Postman
router.get("/me", requireAuth, getMe);

export default router;
