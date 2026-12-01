import { rateLimit } from "express-rate-limit";

const createRateLimiter = (limit: number, message: string) =>
  rateLimit({
    windowMs: 15 * 60 * 1000,
    limit,
    standardHeaders: "draft-8",
    legacyHeaders: false,
    message: { success: false, message },
  });

export const loginRateLimit = createRateLimiter(
  10,
  "Too many login attempts. Please try again later."
);

export const publicCandidateRateLimit = createRateLimiter(
  10,
  "Too many candidate submissions. Please try again later."
);

export const applicationVerificationRateLimit = createRateLimiter(
  10,
  "Too many verification requests. Please try again later."
);

export const applicationSubmissionRateLimit = createRateLimiter(
  10,
  "Too many application submissions. Please try again later."
);

export const publicInquiryRateLimit = createRateLimiter(
  10,
  "Too many employer inquiries. Please try again later."
);
