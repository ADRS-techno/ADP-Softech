import { Router } from "express";
import {
  createContactInquiryController,
  listContactInquiriesController,
  updateContactInquiryStatusController,
} from "../controllers/contactInquiry.controller";
import { authMiddleware } from "../middleware/auth.middleware";
import { authorizePermission } from "../middleware/role.middleware";
import { publicInquiryRateLimit } from "../middleware/rateLimit.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import {
  contactInquiryIdParamsSchema,
  contactInquirySchema,
  contactInquiryStatusSchema,
} from "../validators/contactInquiry.validator";

const router = Router();

router.get(
  "/",
  authMiddleware,
  authorizePermission("inquiries.view"),
  listContactInquiriesController,
);

router.patch(
  "/:id/status",
  authMiddleware,
  authorizePermission("inquiries.edit"),
  validateRequest({
    params: contactInquiryIdParamsSchema,
    body: contactInquiryStatusSchema,
  }),
  updateContactInquiryStatusController,
);

router.post(
  "/",
  publicInquiryRateLimit,
  validateRequest({ body: contactInquirySchema }),
  createContactInquiryController,
);

export default router;
