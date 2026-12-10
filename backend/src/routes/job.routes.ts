
import { Router } from "express";
import {
  createJobController,
  getPublishedJobByJobIdController,
  getPublishedJobsController,
  getAllJobsController,
  getJobByIdController,
  updateJobController,
  updateJobStatusController,
  updateJobPublicationController,
  deleteJobController,
  getJobVersionHistoryController,
  uploadOriginalJobDescriptionController,
  downloadOriginalJobDescriptionController,
  extractJobDescriptionTextController,
  parseJobDescriptionController,
} from "../controllers/job.controller";

import { authMiddleware } from "../middleware/auth.middleware";
import { authorizePermission } from "../middleware/role.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import {
  jobDescriptionUpload,
  jobDescriptionParseUpload,
  validateJobDescriptionFileContent,
  validateOptionalJobDescriptionFileContent,
} from "../middleware/jobDescriptionUpload.middleware";
import {
  createJobSchema,
  publishJobSchema,
  updateJobSchema,
  updateJobStatusSchema,
  publicJobParamsSchema,
  publishedJobsQuerySchema,
} from "../validators/job.validator";

const router = Router();

router.get(
  "/public",
  validateRequest({ query: publishedJobsQuerySchema }),
  getPublishedJobsController
);

router.get(
  "/public/:jobId",
  validateRequest({ params: publicJobParamsSchema }),
  getPublishedJobByJobIdController
);

router.post(
  "/extract-jd",
  authMiddleware,
  authorizePermission("jobs.create"),
  jobDescriptionUpload,
  validateJobDescriptionFileContent,
  extractJobDescriptionTextController
);

router.post(
  "/parse",
  authMiddleware,
  authorizePermission("jobs.create"),
  jobDescriptionParseUpload,
  validateOptionalJobDescriptionFileContent,
  parseJobDescriptionController
);

router.post(
  "/:id/original-jd",
  authMiddleware,
  authorizePermission("jobs.edit"),
  jobDescriptionUpload,
  validateJobDescriptionFileContent,
  uploadOriginalJobDescriptionController
);

router.get(
  "/:id/versions",
  authMiddleware,
  authorizePermission("jobs.view"),
  getJobVersionHistoryController
);

router.get(
  "/:id/versions/:version/original-jd",
  authMiddleware,
  authorizePermission("jobs.view"),
  downloadOriginalJobDescriptionController
);

// Create Job
router.post(
  "/",
  authMiddleware,
  authorizePermission("jobs.create"),
  validateRequest({ body: createJobSchema }),
  createJobController
);

// Get All Jobs
router.get(
  "/",
  authMiddleware,
  authorizePermission("jobs.view"),
  getAllJobsController
);

// Get Job By ID
router.get(
  "/:id",
  authMiddleware,
  authorizePermission("jobs.view"),
  getJobByIdController
);

// Update Job
router.patch(
  "/:id",
  authMiddleware,
  authorizePermission("jobs.edit"),
  validateRequest({ body: updateJobSchema }),
  updateJobController
);

// Update Job Status
router.patch(
  "/:id/status",
  authMiddleware,
  authorizePermission("jobs.edit"),
  validateRequest({ body: updateJobStatusSchema }),
  updateJobStatusController
);

// Publish / Unpublish Job
router.patch(
  "/:id/publication",
  authMiddleware,
  authorizePermission("jobs.edit"),
  validateRequest({ body: publishJobSchema }),
  updateJobPublicationController
);

// Delete Job
router.delete(
  "/:id",
  authMiddleware,
  authorizePermission("jobs.delete"),
  deleteJobController
);

export default router;
