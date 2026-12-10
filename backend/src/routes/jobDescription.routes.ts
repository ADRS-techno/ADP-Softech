import { Router } from "express";
import {
  createJobDescriptionController,
  getJobDescriptionsController,
  getJobDescriptionByIdController,
  updateJobDescriptionController,
  deleteJobDescriptionController,
  uploadJobDescriptionFileController,
  downloadJobDescriptionFileController,
  parseJobDescriptionController,
  convertJobDescriptionToJobController,
  bulkParseJobDescriptionsController,
  getBulkParseStatusController,
  bulkParseRetryController,
  googleSheetsImportController,
} from "../controllers/jobDescription.controller";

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
  createJobDescriptionSchema,
  updateJobDescriptionSchema,
  jobDescriptionIdParamsSchema,
  parseJobDescriptionBodySchema,
  googleSheetsImportSchema,
} from "../validators/jobDescription.validator";

const router = Router();

router.post(
  "/parse",
  authMiddleware,
  authorizePermission("jobs.create"),
  jobDescriptionParseUpload,
  validateOptionalJobDescriptionFileContent,
  parseJobDescriptionController
);

router.post(
  "/bulk-parse",
  authMiddleware,
  authorizePermission("jobs.create"),
  jobDescriptionParseUpload,
  validateOptionalJobDescriptionFileContent,
  bulkParseJobDescriptionsController
);

router.get(
  "/bulk-parse/:batchId/status",
  authMiddleware,
  authorizePermission("jobs.view"),
  getBulkParseStatusController
);

router.post(
  "/bulk-parse/:batchId/retry",
  authMiddleware,
  authorizePermission("jobs.create"),
  bulkParseRetryController
);

router.post(
  "/google-sheets/import",
  authMiddleware,
  authorizePermission("jobs.create"),
  validateRequest({ body: googleSheetsImportSchema }),
  googleSheetsImportController
);

router.post(
  "/",
  authMiddleware,
  authorizePermission("jobs.create"),
  validateRequest({ body: createJobDescriptionSchema }),
  createJobDescriptionController
);

router.get(
  "/",
  authMiddleware,
  authorizePermission("jobs.view"),
  getJobDescriptionsController
);

router.get(
  "/:id",
  authMiddleware,
  authorizePermission("jobs.view"),
  validateRequest({ params: jobDescriptionIdParamsSchema }),
  getJobDescriptionByIdController
);

router.patch(
  "/:id",
  authMiddleware,
  authorizePermission("jobs.edit"),
  validateRequest({ params: jobDescriptionIdParamsSchema, body: updateJobDescriptionSchema }),
  updateJobDescriptionController
);

router.delete(
  "/:id",
  authMiddleware,
  authorizePermission("jobs.delete"),
  validateRequest({ params: jobDescriptionIdParamsSchema }),
  deleteJobDescriptionController
);

router.post(
  "/:id/file",
  authMiddleware,
  authorizePermission("jobs.edit"),
  jobDescriptionUpload,
  validateJobDescriptionFileContent,
  uploadJobDescriptionFileController
);

router.get(
  "/:id/file",
  authMiddleware,
  authorizePermission("jobs.view"),
  validateRequest({ params: jobDescriptionIdParamsSchema }),
  downloadJobDescriptionFileController
);

router.post(
  "/:id/convert-to-job",
  authMiddleware,
  authorizePermission("jobs.create"),
  validateRequest({ params: jobDescriptionIdParamsSchema }),
  convertJobDescriptionToJobController
);

export default router;