import { z } from "zod";

const dateOnlySchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "Date must use YYYY-MM-DD format")
  .refine((value) => {
    const date = new Date(`${value}T00:00:00.000Z`);
    return (
      !Number.isNaN(date.getTime()) &&
      date.toISOString().slice(0, 10) === value
    );
  }, "Date is invalid");

const objectIdSchema = z
  .string()
  .regex(/^[a-f\d]{24}$/i, "ID must be a valid ObjectId");

export const reportsQuerySchema = z
  .object({
    startDate: dateOnlySchema.optional(),
    endDate: dateOnlySchema.optional(),
    recruiterId: objectIdSchema.optional(),
    clientId: objectIdSchema.optional(),
    jobId: objectIdSchema.optional(),
    type: z.enum(["summary", "applications", "candidates"]).optional(),
    format: z.enum(["csv", "xlsx"]).optional(),
    page: z.coerce.number().int().min(1).optional(),
    limit: z.coerce.number().int().min(1).max(1000).optional(),
  })
  .superRefine((filters, context) => {
    if (
      filters.startDate &&
      filters.endDate &&
      filters.startDate > filters.endDate
    ) {
      context.addIssue({
        code: "custom",
        path: ["endDate"],
        message: "End date must be on or after start date",
      });
    }
  });

export type ReportsFilters = z.infer<typeof reportsQuerySchema>;