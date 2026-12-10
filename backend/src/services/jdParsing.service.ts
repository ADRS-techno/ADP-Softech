import {
  MAX_AI_JOB_DESCRIPTION_CHARS,
  extractJobDescriptionWithAi,
  isAiProviderConfigured,
} from "../integrations/ai.provider";
import { extractTextFromDocument } from "../utils/documentText";
import type { JobDescriptionExtractedFields } from "../validators/jobDescription.validator";
import { extractJobDescriptionFieldsWithRules } from "./jdRuleParser.service";

const MAX_JOB_DESCRIPTION_TEXT_LENGTH = 1_000_000;

const badRequest = (message: string) =>
  Object.assign(new Error(message), { statusCode: 400 });

export const JOB_DESCRIPTION_FIELD_NAMES = [
  "jobTitle",
  "jobCode",
  "department",
  "employmentType",
  "experienceMin",
  "experienceMax",
  "location",
  "salaryMin",
  "salaryMax",
  "currency",
  "skills",
  "education",
  "responsibilities",
  "requirements",
  "description",
  "companyName",
  "numberOfOpenings",
  "benefits",
] as const;

export type JobDescriptionFieldName =
  (typeof JOB_DESCRIPTION_FIELD_NAMES)[number];

export interface NormalizedJobDescriptionFields {
  jobTitle: string | null;
  jobCode: string | null;
  department: string | null;
  employmentType: string | null;
  experienceMin: number | null;
  experienceMax: number | null;
  location: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  skills: string[];
  education: string | null;
  responsibilities: string | null;
  requirements: string | null;
  description: string | null;
  companyName: string | null;
  numberOfOpenings: number | null;
  benefits: string | null;
}

export interface JobDescriptionFileInput {
  buffer: Buffer;
  originalname: string;
  mimetype: string;
  size: number;
}

export interface ParseJobDescriptionInput {
  text?: string;
  file?: JobDescriptionFileInput;
}

export interface JobDescriptionAiClient {
  isConfigured(): boolean;
  extract(rawJdText: string): Promise<JobDescriptionExtractedFields>;
}

export interface ParsedJobDescriptionResult {
  fields: NormalizedJobDescriptionFields;
  rawJdText: string;
  source: "paste" | "upload";
  fileName: string | null;
  mimeType: string | null;
  fileSize: number | null;
  parsingStatus: "completed";
  aiUsed: boolean;
  warnings: string[];
  missingFields: JobDescriptionFieldName[];
}

const defaultAiClient: JobDescriptionAiClient = {
  isConfigured: isAiProviderConfigured,
  extract: (rawJdText) => extractJobDescriptionWithAi(rawJdText),
};

const cleanString = (
  value: unknown,
  maxLength: number
): string | null => {
  if (typeof value !== "string") return null;

  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
};

const cleanNumber = (value: unknown): number | null => {
  if (typeof value !== "number" || !Number.isFinite(value) || value < 0) {
    return null;
  }

  return value;
};

const cleanInteger = (value: unknown): number | null => {
  const number = cleanNumber(value);
  return number !== null && Number.isInteger(number) && number > 0
    ? number
    : null;
};

const cleanSkills = (value: unknown): string[] => {
  if (!Array.isArray(value)) return [];

  return [
    ...new Set(
      value
        .filter((skill): skill is string => typeof skill === "string")
        .map((skill) => skill.trim())
        .filter(Boolean)
    ),
  ].slice(0, 200);
};

const normalizeFields = (
  fields: JobDescriptionExtractedFields
): NormalizedJobDescriptionFields => {
  let experienceMin = cleanNumber(fields.experienceMin);
  let experienceMax = cleanNumber(fields.experienceMax);
  if (
    experienceMin !== null &&
    experienceMax !== null &&
    experienceMax < experienceMin
  ) {
    [experienceMin, experienceMax] = [experienceMax, experienceMin];
  }

  let salaryMin = cleanNumber(fields.salaryMin);
  let salaryMax = cleanNumber(fields.salaryMax);
  if (salaryMin !== null && salaryMax !== null && salaryMax < salaryMin) {
    [salaryMin, salaryMax] = [salaryMax, salaryMin];
  }

  return {
    jobTitle: cleanString(fields.jobTitle, 300),
    jobCode: cleanString(fields.jobCode, 100),
    department: cleanString(fields.department, 200),
    employmentType: cleanString(fields.employmentType, 100),
    experienceMin,
    experienceMax,
    location: cleanString(fields.location, 300),
    salaryMin,
    salaryMax,
    currency: cleanString(fields.currency, 10)?.toUpperCase() ?? null,
    skills: cleanSkills(fields.skills),
    education: cleanString(fields.education, 2_000),
    responsibilities: cleanString(fields.responsibilities, 50_000),
    requirements: cleanString(fields.requirements, 50_000),
    description: cleanString(fields.description, 200_000),
    companyName: cleanString(fields.companyName, 300),
    numberOfOpenings: cleanInteger(fields.numberOfOpenings),
    benefits: cleanString(fields.benefits, 50_000),
  };
};

const mergeFields = (
  preferred: NormalizedJobDescriptionFields,
  fallback: NormalizedJobDescriptionFields
): NormalizedJobDescriptionFields => ({
  jobTitle: preferred.jobTitle ?? fallback.jobTitle,
  jobCode: preferred.jobCode ?? fallback.jobCode,
  department: preferred.department ?? fallback.department,
  employmentType: preferred.employmentType ?? fallback.employmentType,
  experienceMin: preferred.experienceMin ?? fallback.experienceMin,
  experienceMax: preferred.experienceMax ?? fallback.experienceMax,
  location: preferred.location ?? fallback.location,
  salaryMin: preferred.salaryMin ?? fallback.salaryMin,
  salaryMax: preferred.salaryMax ?? fallback.salaryMax,
  currency: preferred.currency ?? fallback.currency,
  skills:
    preferred.skills.length > 0 ? preferred.skills : fallback.skills,
  education: preferred.education ?? fallback.education,
  responsibilities:
    preferred.responsibilities ?? fallback.responsibilities,
  requirements: preferred.requirements ?? fallback.requirements,
  description: preferred.description ?? fallback.description,
  companyName: preferred.companyName ?? fallback.companyName,
  numberOfOpenings:
    preferred.numberOfOpenings ?? fallback.numberOfOpenings,
  benefits: preferred.benefits ?? fallback.benefits,
});

const getMissingFields = (
  fields: NormalizedJobDescriptionFields
): JobDescriptionFieldName[] =>
  JOB_DESCRIPTION_FIELD_NAMES.filter((field) => {
    const value = fields[field];
    return value === null || (Array.isArray(value) && value.length === 0);
  });

const readRawText = async (
  input: ParseJobDescriptionInput
): Promise<string> => {
  if (input.file) {
    return extractTextFromDocument(input.file.buffer, input.file.mimetype);
  }

  if (typeof input.text !== "string") {
    throw badRequest("Provide job description text or a file.");
  }

  if (!input.text.trim()) {
    throw badRequest("Job description text cannot be empty.");
  }

  if (input.text.length > MAX_JOB_DESCRIPTION_TEXT_LENGTH) {
    throw badRequest("Job description text is too large.");
  }

  return input.text;
};

/**
 * Parses a pasted or uploaded JD into reviewable fields. Nothing is persisted:
 * persistence only happens after the user explicitly confirms in the UI.
 */
export const parseJobDescription = async (
  input: ParseJobDescriptionInput,
  options: { aiClient?: JobDescriptionAiClient } = {}
): Promise<ParsedJobDescriptionResult> => {
  const rawJdText = await readRawText(input);
  const warnings: string[] = [];
  const ruleFields = normalizeFields(
    extractJobDescriptionFieldsWithRules(rawJdText)
  );
  const aiClient = options.aiClient ?? defaultAiClient;

  let fields = ruleFields;
  let aiUsed = false;

  if (rawJdText.length > MAX_AI_JOB_DESCRIPTION_CHARS) {
    warnings.push(
      "The job description was truncated before AI parsing to stay within provider limits."
    );
  }

  if (aiClient.isConfigured()) {
    try {
      const aiFields = normalizeFields(await aiClient.extract(rawJdText));
      fields = mergeFields(aiFields, ruleFields);
      aiUsed = true;
    } catch {
      warnings.push(
        "AI parsing failed. Rule-based extraction was used instead."
      );
    }
  } else {
    warnings.push(
      "AI parsing is not configured. Rule-based extraction was used."
    );
  }

  const missingFields = getMissingFields(fields);
  if (missingFields.length === JOB_DESCRIPTION_FIELD_NAMES.length) {
    warnings.push(
      "No structured fields could be detected in the job description."
    );
  }

  return {
    fields,
    rawJdText,
    source: input.file ? "upload" : "paste",
    fileName: input.file?.originalname ?? null,
    mimeType: input.file?.mimetype ?? null,
    fileSize: input.file?.size ?? null,
    parsingStatus: "completed",
    aiUsed,
    warnings,
    missingFields,
  };
};
