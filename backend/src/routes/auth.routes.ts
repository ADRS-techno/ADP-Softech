
import { Router } from "express";
import {
  loginController,
  logoutController,
  createRecruiterController,
} from "../controllers/auth.controller";
import { authMiddleware, AuthRequest } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import {
  createRecruiterSchema,
  loginSchema,
} from "../validators/auth.validator";
import { loginRateLimit } from "../middleware/rateLimit.middleware";

import User from "../models/User";

const router = Router();

// Login
router.post(
  "/login",
  loginRateLimit,
  validateRequest({ body: loginSchema }),
  loginController
);

// Logout
router.post("/logout", logoutController);

// Authentication test
router.get("/me", authMiddleware, async (req: AuthRequest, res) => {
  const profile = await User.findById(req.user!.userId).select("name email");
  res.status(200).json({
    success: true,
    message: "Authentication successful!",
    user: { ...req.user, name: profile?.name, email: profile?.email },
  });
});

// Super Admin only test route
router.get(
  "/admin-test",
  authMiddleware,
  authorizeRoles("super_admin"),
  (req: AuthRequest, res) => {
    res.status(200).json({
      success: true,
      message: "Super Admin access granted!",
      user: req.user,
    });
  }
);

// Create Recruiter (Super Admin only)
router.post(
  "/create-recruiter",
  authMiddleware,
  authorizeRoles("super_admin"),
  validateRequest({ body: createRecruiterSchema }),
  createRecruiterController
);

export default router;
