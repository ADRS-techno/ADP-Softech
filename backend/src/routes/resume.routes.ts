import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { authorizePermission } from "../middleware/role.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import {
  resumeParamsSchema,
  resumeVersionParamsSchema,
} from "../validators/resume.validator";
import { resumeUpload } from "../middleware/resumeUpload.middleware";
import {
    downloadResumeController,
  getCandidateResumesController,
  getLatestResumeController,
  getResumeVersionHistoryController,
  uploadResumeController,
} from "../controllers/resume.controller";

const router = Router();

// Authentication and authorization
router.use(authMiddleware);

// Upload resume
router.post(
  "/:candidateId/upload",
  authorizePermission("candidates.edit"),
  validateRequest({ params: resumeVersionParamsSchema }),
  resumeUpload,
  uploadResumeController
);

// Get all resumes of a candidate
router.get(
  "/:candidateId",
  authorizePermission("candidates.view"),
  validateRequest({ params: resumeVersionParamsSchema }),
  getCandidateResumesController
);

// Get latest resume of a candidate
router.get(
  "/:candidateId/latest",
  authorizePermission("candidates.view"),
  validateRequest({ params: resumeVersionParamsSchema }),
  getLatestResumeController
);

// Get resume version history
router.get(
  "/:candidateId/versions",
  authorizePermission("candidates.view"),
  validateRequest({ params: resumeVersionParamsSchema }),
  getResumeVersionHistoryController
);
// Download resume
router.get(
  "/:candidateId/:resumeId/download",
  authorizePermission("candidates.view"),
  validateRequest({ params: resumeParamsSchema }),
  downloadResumeController
);

export default router;