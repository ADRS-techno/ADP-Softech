import { Router } from "express";
import { createEmployerInquiryController } from "../controllers/employerInquiry.controller";
import { publicInquiryRateLimit } from "../middleware/rateLimit.middleware";
import { validateRequest } from "../middleware/validate.middleware";
import { employerInquirySchema } from "../validators/employerInquiry.validator";

const router = Router();

router.post(
  "/",
  publicInquiryRateLimit,
  validateRequest({ body: employerInquirySchema }),
  createEmployerInquiryController
);

export default router;
