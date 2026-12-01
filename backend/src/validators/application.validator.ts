import { z } from "zod";
import { APPLICATION_STATUSES } from "../constants/applicationStatus";

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/)
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  });

export const applicationIdParamsSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i),
});

export const applicationQuerySchema = z
  .object({
    status: z.enum(APPLICATION_STATUSES).optional(),
    jobId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
    search: z.string().trim().min(1).max(100).optional(),
    location: z.string().trim().min(1).max(100).optional(),
    minExperience: z.coerce.number().finite().min(0).max(80).optional(),
    maxExperience: z.coerce.number().finite().min(0).max(80).optional(),
    startDate: dateOnlySchema.optional(),
    endDate: dateOnlySchema.optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(100).optional(),
    sortBy: z
      .enum(["createdAt", "updatedAt", "applicationId", "status"])
      .optional(),
    sortOrder: z.enum(["asc", "desc"]).optional(),
  })
  .superRefine((query, context) => {
    if (
      query.minExperience !== undefined &&
      query.maxExperience !== undefined &&
      query.minExperience > query.maxExperience
    ) {
      context.addIssue({
        code: "custom",
        path: ["maxExperience"],
        message: "Maximum experience must be at least minimum experience",
      });
    }
    if (
      query.startDate &&
      query.endDate &&
      query.startDate > query.endDate
    ) {
      context.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "End date must be on or after start date",
      });
    }
  });

export const applicationTagsSchema = z
  .object({
    tags: z
      .array(z.string().trim().min(1).max(50))
      .max(20)
      .refine(
        (tags) =>
          new Set(tags.map((tag) => tag.toLowerCase())).size === tags.length,
        "Application tags must be unique"
      ),
  })
  .strict();
