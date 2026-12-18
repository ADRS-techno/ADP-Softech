import { z } from "zod";
import {
  JOB_DESCRIPTION_FILE_FORMATS,
  JOB_DESCRIPTION_PARSING_STATUSES,
  JOB_DESCRIPTION_SOURCES,
} from "../constants/jobDescription";

const optionalString = (maxLength: number) =>
  z.string().trim().max(maxLength).nullable().optional();

const toOptionalNumberValue = (value: unknown): unknown => {
  if (value === null || value === undefined) return value;
  if (typeof value !== "string") return value;

  const trimmed = value.trim();
  if (trimmed === "") return undefined;

  const parsed = Number(trimmed);
  return Number.isFinite(parsed) ? parsed : value;
};

const optionalNumber = () =>
  z.preprocess(
    toOptionalNumberValue,
    z.number().finite().min(0).nullable().optional()
  );

const optionalInteger = (minimum: number) =>
  z.preprocess(
    toOptionalNumberValue,
    z.number().int().min(minimum).nullable().optional()
  );

const emptyStringSchema = z.string().trim().max(0);

const skillsSchema = z
  .union([
    z.array(z.string().trim().max(100)).max(200),
    emptyStringSchema,
    z.null(),
  ])
  .optional()
  .transform((value) => {
    if (value === undefined) return undefined;
    if (!Array.isArray(value)) return [];

    return [...new Set(value.map((skill) => skill.trim()).filter(Boolean))];
  });

const currencySchema = z
  .string()
  .trim()
  .max(10)
  .nullable()
  .optional()
  .transform((value) =>
    value === null || value === undefined ? value : value.toUpperCase()
  );

const rawJdFileSchema = z
  .object({
    storageKey: z.string().trim().min(1).max(1000),
    originalFileName: optionalString(255),
    mimeType: optionalString(150),
    fileSize: optionalInteger(1),
    format: z.enum(JOB_DESCRIPTION_FILE_FORMATS).nullable().optional(),
  })
  .strict()
  .nullable()
  .optional();

const rawJdTextSchema = z
  .string()
  .min(1, "Raw JD text is required")
  .max(1000000)
  .refine((value) => value.trim().length > 0, {
    message: "Raw JD text cannot be empty",
  });

/**
 * Fields that can be extracted from a JD. Every extracted field is optional
 * and has no default value so that missing information stays missing instead
 * of being fabricated by the parser.
 */
const jobDescriptionExtractedFieldsBaseSchema = z.object({
  jobTitle: optionalString(300),
  jobCode: optionalString(100),
  department: optionalString(200),
  employmentType: optionalString(100),
  workMode: z.enum(["remote", "hybrid", "onsite"]).nullable().optional(),
  experienceMin: optionalNumber(),
  experienceMax: optionalNumber(),
  location: optionalString(300),
  salaryMin: optionalNumber(),
  salaryMax: optionalNumber(),
  currency: currencySchema,
  skills: skillsSchema,
  education: optionalString(2000),
  responsibilities: optionalString(50000),
  requirements: optionalString(50000),
  description: optionalString(200000),
  companyName: optionalString(300),
  numberOfOpenings: optionalInteger(1),
  benefits: optionalString(50000),
});

const jobDescriptionPersistedFieldsSchema =
  jobDescriptionExtractedFieldsBaseSchema.extend({
    source: z.enum(JOB_DESCRIPTION_SOURCES).optional(),
    parsingStatus: z.enum(JOB_DESCRIPTION_PARSING_STATUSES).optional(),
    rawJdText: rawJdTextSchema,
    rawJdFile: rawJdFileSchema,
  });

type RangeCheckedFields = {
  experienceMin?: number | null;
  experienceMax?: number | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
};

const validateRanges = (
  data: RangeCheckedFields,
  context: z.RefinementCtx
): void => {
  if (
    data.experienceMin !== null &&
    data.experienceMin !== undefined &&
    data.experienceMax !== null &&
    data.experienceMax !== undefined &&
    data.experienceMax < data.experienceMin
  ) {
    context.addIssue({
      code: "custom",
      path: ["experienceMax"],
      message:
        "experienceMax must be greater than or equal to experienceMin",
    });
  }

  if (
    data.salaryMin !== null &&
    data.salaryMin !== undefined &&
    data.salaryMax !== null &&
    data.salaryMax !== undefined &&
    data.salaryMax < data.salaryMin
  ) {
    context.addIssue({
      code: "custom",
      path: ["salaryMax"],
      message: "salaryMax must be greater than or equal to salaryMin",
    });
  }
};

/**
 * Validates a JD as it is stored. Missing extracted fields are accepted; only
 * the raw source text is required so the parsed record remains auditable.
 */
export const createJobDescriptionSchema =
  jobDescriptionPersistedFieldsSchema.superRefine(validateRanges);

/**
 * Update validation accepts any subset of fields. Empty strings and null are
 * allowed for optional extracted fields.
 */
export const updateJobDescriptionSchema = jobDescriptionPersistedFieldsSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required for update",
  })
  .superRefine(validateRanges);

/**
 * Validation for an AI extraction response. No defaults are applied, so any
 * field the AI could not find must be omitted or explicitly empty. Range
 * checks reject internally inconsistent values instead of silently accepting
 * them.
 */
export const jobDescriptionAiExtractedFieldsSchema =
  jobDescriptionExtractedFieldsBaseSchema.superRefine(validateRanges);

/**
 * Request body accepted by POST /api/jobs/parse when the JD is pasted as text.
 * The text is not trimmed here so the original source can be preserved.
 */
export const parseJobDescriptionBodySchema = z
  .object({
    text: z
      .string()
      .max(1000000, "Job description text is too large")
      .refine((value) => value.trim().length > 0, {
        message: "Job description text cannot be empty",
      }),
  })
  .strict();

export const jobDescriptionIdParamsSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, "ID must be a valid ObjectId"),
});

export const googleSheetsImportSchema = z.object({
  spreadsheetUrl: z.string().url("Invalid spreadsheet URL").trim(),
  columnMapping: z
    .record(z.string(), z.string())
    .optional()
    .describe("Mapping of spreadsheet column headers to JD field names"),
  source: z.enum(["google_sheets"]).default("google_sheets"),
});

export type JobDescriptionCreateInput = z.infer<
  typeof createJobDescriptionSchema
>;
export type JobDescriptionUpdateInput = z.infer<
  typeof updateJobDescriptionSchema
>;
export type JobDescriptionExtractedFields = z.infer<
  typeof jobDescriptionAiExtractedFieldsSchema
>;
export type JobDescriptionIdParams = z.infer<
  typeof jobDescriptionIdParamsSchema
>;
export type ParseJobDescriptionBody = z.infer<
  typeof parseJobDescriptionBodySchema
>;
export type GoogleSheetsImportInput = z.infer<
  typeof googleSheetsImportSchema
>;
