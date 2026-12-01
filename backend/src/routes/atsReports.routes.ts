import { Router } from "express";
import {
  exportATSReportController,
  getATSCandidateReportController,
  getATSDistributionReportController,
  getATSJobsReportController,
  getATSRecruiterReportController,
  getATSSkillsReportController,
} from "../controllers/atsReports.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { authorizePermission } from "../middleware/role.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import {
  atsCandidateParamsSchema,
  atsExportQuerySchema,
  atsReportQuerySchema,
} from "../validators/ats.validator";

const router = Router();

router.use(authMiddleware);

router.get(
  "/distribution",
  authorizePermission("reports.view"),
  validateRequest({ query: atsReportQuerySchema }),
  getATSDistributionReportController
);
router.get(
  "/jobs",
  authorizePermission("reports.view"),
  validateRequest({ query: atsReportQuerySchema }),
  getATSJobsReportController
);
router.get(
  "/skills",
  authorizePermission("reports.view"),
  validateRequest({ query: atsReportQuerySchema }),
  getATSSkillsReportController
);
router.get(
  "/recruiters",
  authorizePermission("reports.view"),
  validateRequest({ query: atsReportQuerySchema }),
  getATSRecruiterReportController
);
router.get(
  "/candidates/:candidateId",
  authorizePermission("reports.view"),
  validateRequest({
    params: atsCandidateParamsSchema,
    query: atsReportQuerySchema,
  }),
  getATSCandidateReportController
);
router.get(
  "/export",
  authorizePermission("reports.export"),
  validateRequest({ query: atsExportQuerySchema }),
  exportATSReportController
);

export default router;
