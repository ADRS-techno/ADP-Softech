import { z } from "zod";
import { CLIENT_SUBMISSION_STATUSES } from "../models/ClientSubmission";

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i);

export const clientSubmissionApplicationParamsSchema = z.object({
  id: objectIdSchema,
});

export const clientSubmissionParamsSchema = z.object({
  submissionId: objectIdSchema,
});

export const clientSubmissionHistoryQuerySchema = z.object({
  page: z.coerce.number().int().min(1).optional(),
  limit: z.coerce.number().int().min(1).max(100).optional(),
});

export const clientSubmissionUpdateBodySchema = z
  .object({
    status: z.enum(CLIENT_SUBMISSION_STATUSES),
    feedback: z.string().trim().max(2000).optional(),
  })
  .strict();
