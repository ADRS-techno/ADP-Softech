
import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import { resumeVersionParamsSchema } from "../validators/resume.validator";
import {
  getCandidateResumesController,
  getLatestResumeController,
  getResumeVersionHistoryController,
} from "../controllers/resume.controller";

const router = Router();

// Authentication and authorization
router.use(authMiddleware);
router.use(authorizeRoles("super_admin", "recruiter"));

// Get all resumes of a candidate
router.get(
  "/:candidateId",
  validateRequest({ params: resumeVersionParamsSchema }),
  getCandidateResumesController
);

// Get latest resume of a candidate
router.get(
  "/:candidateId/latest",
  validateRequest({ params: resumeVersionParamsSchema }),
  getLatestResumeController
);

// Get resume version history
router.get(
  "/:candidateId/versions",
  validateRequest({ params: resumeVersionParamsSchema }),
  getResumeVersionHistoryController
);

export default router;
