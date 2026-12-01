import { z } from "zod";

const objectIdSchema = z.string().regex(/^[a-f\d]{24}$/i, "ID must be a valid ObjectId");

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

export const atsApplicationParamsSchema = z.object({
  applicationId: objectIdSchema,
});

export const atsAnalysisParamsSchema = z.object({
  analysisId: objectIdSchema,
});

export const atsHistoryQuerySchema = z.object({
  page: z.string().regex(/^[1-9]\d*$/).optional(),
  limit: z.string().regex(/^[1-9]\d*$/).optional(),
}).superRefine((query, context) => {
  if (Number(query.limit ?? "20") > 100) {
    context.addIssue({
      code: "custom",
      path: ["limit"],
      message: "Page size cannot exceed 100",
    });
  }
});

export const atsResultsQuerySchema = z
  .object({
    page: z.string().regex(/^[1-9]\d*$/).optional(),
    limit: z.string().regex(/^[1-9]\d*$/).optional(),
    jobId: objectIdSchema.optional(),
    scoreBand: z
      .enum(["strong_match", "good_match", "moderate_match", "low_match"])
      .optional(),
    status: z
      .enum(["pending", "processing", "completed", "failed"])
      .optional(),
    startDate: dateOnlySchema.optional(),
    endDate: dateOnlySchema.optional(),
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

    if (Number(filters.limit ?? "20") > 100) {
      context.addIssue({
        code: "custom",
        path: ["limit"],
        message: "Page size cannot exceed 100",
      });
    }
  });

export const atsNoteBodySchema = z.object({
  note: z.string().trim().min(1).max(2000),
});

export const atsOverrideBodySchema = z.object({
  decision: z.enum(["shortlist", "review", "reject"]),
  score: z.number().finite().min(0).max(100).optional(),
  reason: z.string().trim().min(5).max(2000),
});

const weightSchema = z.number().int().min(0).max(100);
const thresholdSchema = z.number().int().min(0).max(100);

export const atsConfigurationBodySchema = z
  .object({
    weights: z
      .object({
        technicalSkills: weightSchema,
        relevantExperience: weightSchema,
        requiredTechnologies: weightSchema,
        responsibilities: weightSchema,
        educationCertifications: weightSchema,
        otherRequirements: weightSchema,
      })
      .strict(),
    scoreBands: z
      .object({
        strongMatchMin: thresholdSchema,
        goodMatchMin: thresholdSchema,
        moderateMatchMin: thresholdSchema,
      })
      .strict(),
  })
  .strict()
  .superRefine((configuration, context) => {
    const total = Object.values(configuration.weights).reduce(
      (sum, weight) => sum + weight,
      0
    );
    if (total !== 100) {
      context.addIssue({
        code: "custom",
        path: ["weights"],
        message: "ATS category weights must total exactly 100",
      });
    }

    const bands = configuration.scoreBands;
    if (
      bands.moderateMatchMin >= bands.goodMatchMin ||
      bands.goodMatchMin >= bands.strongMatchMin
    ) {
      context.addIssue({
        code: "custom",
        path: ["scoreBands"],
        message:
          "Score bands must satisfy moderate < good < strong, with distinct thresholds",
      });
    }
  });

export type ATSResultsQuery = z.infer<typeof atsResultsQuerySchema>;

const reportFilters = {
  page: z.string().regex(/^[1-9]\d*$/).optional(),
  limit: z.string().regex(/^[1-9]\d*$/).optional(),
  startDate: dateOnlySchema.optional(),
  endDate: dateOnlySchema.optional(),
  recruiterId: objectIdSchema.optional(),
  clientId: objectIdSchema.optional(),
  jobId: objectIdSchema.optional(),
};

export const atsReportQuerySchema = z
  .object(reportFilters)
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
    if (Number(filters.limit ?? "20") > 100) {
      context.addIssue({
        code: "custom",
        path: ["limit"],
        message: "Page size cannot exceed 100",
      });
    }
  });
export type ATSReportQuery = z.infer<typeof atsReportQuerySchema>;

export const atsCandidateParamsSchema = z.object({
  candidateId: objectIdSchema,
});

export const atsExportQuerySchema = z
  .object({
    ...reportFilters,
    type: z.enum([
      "distribution",
      "jobs",
      "skills",
      "recruiters",
      "candidate",
    ]),
    candidateId: objectIdSchema.optional(),
    format: z.enum(["csv", "xlsx"]).optional(),
  })
  .superRefine((filters, context) => {
    if (filters.type === "candidate" && !filters.candidateId) {
      context.addIssue({
        code: "custom",
        path: ["candidateId"],
        message: "Candidate ID is required for candidate exports",
      });
    }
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
    if (Number(filters.limit ?? "100") > 1000) {
      context.addIssue({
        code: "custom",
        path: ["limit"],
        message: "Export page size cannot exceed 1000",
      });
    }
  });
export type ATSExportQuery = z.infer<typeof atsExportQuerySchema>;
