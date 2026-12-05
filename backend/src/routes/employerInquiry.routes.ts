import { Router } from "express";
import {
  createEmployerInquiryController,
  listEmployerInquiriesController,
  updateEmployerInquiryStatusController,
} from "../controllers/employerInquiry.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { authorizePermission } from "../middleware/role.middleware";
import { publicInquiryRateLimit } from "../middleware/rateLimit.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import {
  employerInquirySchema,
  employerInquiryStatusSchema,
  inquiryIdParamsSchema,
} from "../validators/employerInquiry.validator";

const router = Router();

router.get(
  "/",
  authMiddleware,
  authorizePermission("inquiries.view"),
  listEmployerInquiriesController,
);

router.patch(
  "/:id/status",
  authMiddleware,
  authorizePermission("inquiries.edit"),
  validateRequest({
    params: inquiryIdParamsSchema,
    body: employerInquiryStatusSchema,
  }),
  updateEmployerInquiryStatusController,
);

router.post(
  "/",
  publicInquiryRateLimit,
  validateRequest({ body: employerInquirySchema }),
  createEmployerInquiryController
);

export default router;
