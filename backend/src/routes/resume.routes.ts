import { Router } from "express";
import { authMiddleware } from "../middleware/auth.middleware";
import { authorizeRoles } from "../middleware/role.middleware";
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
router.use(authorizeRoles("super_admin", "recruiter"));

// Upload resume
router.post(
  "/:candidateId/upload",
  validateRequest({ params: resumeVersionParamsSchema }),
  resumeUpload,
  uploadResumeController
);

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
// Download resume
router.get(
  "/:candidateId/:resumeId/download",
  validateRequest({ params: resumeParamsSchema }),
  downloadResumeController
);

export default router;