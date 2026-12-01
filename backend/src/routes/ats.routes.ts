import { Router } from "express";
import {
  addATSRecruiterNoteController,
  getATSAnalysisController,
  getATSAnalysisHistoryController,
  getATSConfigurationController,
  getATSResultsController,
  initiateATSAnalysisController,
  overrideATSAssessmentController,
  reprocessATSAnalysisController,
  retryATSAnalysisController,
  updateATSConfigurationController,
} from "../controllers/ats.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import {
  authorizePermission,
  authorizeRoles,
} from "../middleware/role.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import {
  atsAnalysisParamsSchema,
  atsApplicationParamsSchema,
  atsConfigurationBodySchema,
  atsHistoryQuerySchema,
  atsNoteBodySchema,
  atsOverrideBodySchema,
  atsResultsQuerySchema,
} from "../validators/ats.validator";

const router = Router();

router.use(authMiddleware);

router.get(
  "/config",
  authorizePermission("applications.view"),
  getATSConfigurationController
);
router.patch(
  "/config",
  authorizeRoles("super_admin"),
  validateRequest({ body: atsConfigurationBodySchema }),
  updateATSConfigurationController
);

router.get(
  "/results",
  authorizePermission("reports.view"),
  validateRequest({ query: atsResultsQuerySchema }),
  getATSResultsController
);

router.post(
  "/analysis/:analysisId/override",
  authorizePermission("applications.edit"),
  validateRequest({
    params: atsAnalysisParamsSchema,
    body: atsOverrideBodySchema,
  }),
  overrideATSAssessmentController
);

router.post(
  "/applications/:applicationId/analyze",
  authorizePermission("applications.edit"),
  validateRequest({ params: atsApplicationParamsSchema }),
  initiateATSAnalysisController
);
router.post(
  "/applications/:applicationId/retry",
  authorizePermission("applications.edit"),
  validateRequest({ params: atsApplicationParamsSchema }),
  retryATSAnalysisController
);
router.post(
  "/applications/:applicationId/reprocess",
  authorizePermission("applications.edit"),
  validateRequest({ params: atsApplicationParamsSchema }),
  reprocessATSAnalysisController
);
router.post(
  "/applications/:applicationId/notes",
  authorizePermission("applications.edit"),
  validateRequest({
    params: atsApplicationParamsSchema,
    body: atsNoteBodySchema,
  }),
  addATSRecruiterNoteController
);
router.get(
  "/applications/:applicationId/history",
  authorizePermission("applications.view"),
  validateRequest({
    params: atsApplicationParamsSchema,
    query: atsHistoryQuerySchema,
  }),
  getATSAnalysisHistoryController
);
router.get(
  "/applications/:applicationId",
  authorizePermission("applications.view"),
  validateRequest({ params: atsApplicationParamsSchema }),
  getATSAnalysisController
);

export default router;
