import { z } from "zod";

const objectIdSchema = z
  .string()
  .trim()
  .regex(/^[a-fA-F0-9]{24}$/, "Invalid MongoDB ID");

export const resumeUploadSchema = z.object({
  candidateId: objectIdSchema,
});

export const resumeParamsSchema = z.object({
  candidateId: objectIdSchema,
  resumeId: objectIdSchema,
});

export const resumeVersionParamsSchema = z.object({
  candidateId: objectIdSchema,
});