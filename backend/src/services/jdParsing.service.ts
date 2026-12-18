import {
  MAX_AI_JOB_DESCRIPTION_CHARS,
  extractJobDescriptionWithAi,
  isAiProviderConfigured,
} from "../integrations/ai.provider";
import { extractTextFromDocument } from "../utils/documentText";
import type { JobDescriptionExtractedFields } from "../validators/jobDescription.validator";
import {
  cleanJdTextBlock,
  extractJobDescriptionFieldsWithRules,
  isNonTitleHeadingOrMetadata,
  removeTitleLine,
} from "./jdRuleParser.service";

const MAX_JOB_DESCRIPTION_TEXT_LENGTH = 1_000_000;

const badRequest = (message: string) =>
  Object.assign(new Error(message), { statusCode: 400 });

export const JOB_DESCRIPTION_FIELD_NAMES = [
  "jobTitle",
  "jobCode",
  "department",
  "employmentType",
  "workMode",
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
  workMode: "remote" | "hybrid" | "onsite" | null;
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

// ──────────────────────────────────────────────────────────────────────────────
// PARSING STRATEGY: AI first, rule-based fallback
// ──────────────────────────────────────────────────────────────────────────────

// Set to false to use rule-only parsing (for debugging/testing)
const USE_AI_PARSING = true;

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

  const seen = new Set<string>();
  const skills: string[] = [];
  for (const raw of value) {
    if (typeof raw !== "string") continue;
    const skill = raw.trim().replace(/["”]+$/, "").replace(/\.+$/, "");
    if (!skill) continue;
    const key = skill.toLowerCase().replace(/\.js$/, "");
    if (seen.has(key)) continue;
    seen.add(key);
    skills.push(skill);
  }
  return skills.slice(0, 200);
};

/**
 * Reduce any extracted title to ONLY the job title: first line, no
 * greeting/label/prefix words, no trailing Exp/Location/Salary clauses
 * or " | ..." junk, capped in length. Returns null when nothing
 * title-like remains (so merging can fall back to the rule-based title).
 */
const sanitizeJobTitle = (value: unknown): string | null => {
  if (typeof value !== "string") return null;

  let title = (value.split("\n")[0] ?? "")
    .replace(/\*+/g, "")
    .replace(/^[\s#>*•\-–—"“”]+/, "")
    .replace(/["”]+$/, "")
    .trim();
  if (!title) return null;

  // Strip leading greeting, label and hiring prefixes (possibly nested).
  for (let i = 0; i < 3; i += 1) {
    const before = title;
    title = title
      .replace(
        /^(?:good\s+(?:morning|afternoon|evening|day)(?:\s+(?:team|all|everyone|folks))?|hello|hi|hey|greetings|dear\s+(?:team|hiring(?:\s+manager)?|sir|madam|all))\b\s*[,:\-–—]*\s*/i,
        ""
      )
      .replace(
        /^(?:job\s+title|title|position|role|designation|post|job\s+description|jd)\s*[:：\-–—]\s*/i,
        ""
      )
      .replace(
        /^(?:we\s+are\s+|we're\s+)?(?:looking\s+for|hiring(?:\s+for)?|searching\s+for|need(?:ed|ing)?|opening\s+for|urgent(?:ly)?\s+(?:requirement|opening|hiring)(?:\s+for)?)\s+(?:a|an|the\s+)?(?:roles?\s+of\s+)?/i,
        ""
      )
      .trim();
    if (title === before) break;
  }

  if (!title) return null;

  // A metadata line is never a title: "Deployment Type: Onsite",
  // "Work Mode: Remote", "Location: Pune", "Exp: 5 years", ...
  const metadataLabel = title.match(
    /^([A-Za-z][A-Za-z\s/&+-]{0,40}?)\s*[:：]\s*\S/
  );
  if (metadataLabel) {
    const label = metadataLabel[1].trim().toLowerCase().replace(/\s+/g, " ");
    const metadataLabels = new Set([
      "deployment type", "deployment", "work mode", "mode of work",
      "location type", "employment type", "job type", "work type",
      "engagement", "engagement type", "domain", "contract duration",
      "location", "work location", "exp", "experience", "salary", "ctc",
      "budget", "rate", "compensation", "pay", "skills", "skill", "skill set",
      "mandatory skills", "required skills", "preferred skills", "technical skills",
      "key skills", "good to have", "nice to have", "must have", "should have",
      "start date", "joining date", "rounds of interview", "interview rounds",
      "additional information", "department", "company", "company name", "client",
      "notice period", "shift", "shift timing", "shift timings", "timing", "timings",
      "time zone", "timezone", "duration", "openings", "type", "mode",
      "qualification", "qualifications", "education", "job code", "job id",
    ]);
    if (metadataLabels.has(label)) return null;
  }

  // Section headings, skill headers, and metadata-only lines are never titles.
  if (isNonTitleHeadingOrMetadata(title)) {
    return null;
  }

  // A greeting-only remainder is not a title.
  if (
    /^(?:good\s+(?:morning|afternoon|evening|day)|hello|hi|hey|greetings|dear)\b/i.test(
      title
    )
  ) {
    return null;
  }

  // Cut trailing metadata clauses: " Exp: 5 years", " - Remote",
  // " | 5+ years ...", " - 80K PM", comma + metadata, " | anything".
  title = title
    .replace(
      /\s+(?:exp|experience|location|salary|ctc|budget|notice\s+period)\s*[:\-–—].*$/i,
      ""
    )
    .replace(
      /\s*[-–—|•·]\s*(?:exp|experience|location|salary|ctc|budget|remote|hybrid|onsite|on-site|notice|skills?|shift|timings?|duration)\b.*$/i,
      ""
    )
    .replace(/\s*[-–—|•·]\s*\d+\s*\+?\s*(?:years?|yrs?)\b.*$/i, "")
    .replace(/\s*[-–—|•·]\s*\d+[kl]?\s*(?:pm|lpm)\b.*$/i, "")
    .replace(/\s*\|\s*.*$/, "")
    .trim();

  title = title
    .replace(/,?\s*\byou\s+will\s+be\b.*$/i, "")
    .replace(/,?\s*\bwill\s+be\s+(based|responsible|working|located)\b.*$/i, "")
    .trim();

  const commaIndex = title.indexOf(",");
  if (commaIndex > 0) {
    const afterComma = title.slice(commaIndex + 1).trim().toLowerCase();
    if (
      /\d+\s*\+?\s*(?:years?|yrs?)\b/.test(afterComma) ||
      /^(immediate|urgent|remote|hybrid|onsite|on-site|ctc|salary|budget|based|location|experience)\b/.test(
        afterComma
      )
    ) {
      title = title.slice(0, commaIndex).trim();
    }
  }

  title = title
    .replace(/\+(?=[A-Za-z])/g, "+ ")
    .replace(/\s+/g, " ")
    .replace(/[\s\-–—,;:]+$/, "")
    .trim();

  if (!title || title.length < 3) return null;
  if (isNonTitleHeadingOrMetadata(title)) return null;
  if (/^(job|title|position|role|opening|vacancy)$/i.test(title)) return null;

  // Sentence-like junk: cut at a clause verb, then cap at 10 words.
  const words = title.split(/\s+/);
  if (words.length > 12) {
    const clause = title.search(/\s+(?:with|who|responsible\s+for|having)\s+/i);
    if (clause > 0) title = title.slice(0, clause).trim();
  }
  if (title.split(/\s+/).length > 10) {
    title = title.split(/\s+/).slice(0, 10).join(" ");
  }

  return title.slice(0, 100).replace(/[\s\-–—,;:]+$/, "") || null;
};

const cleanWorkMode = (
  value: unknown
): "remote" | "hybrid" | "onsite" | null => {
  if (typeof value !== "string") return null;
  const lower = value.trim().toLowerCase().replace(/[\s_]+/g, "-");
  if (lower === "remote") return "remote";
  if (lower === "hybrid") return "hybrid";
  if (lower === "onsite" || lower === "on-site") return "onsite";
  if (/\bhybrid\b/.test(lower)) return "hybrid";
  if (/\bremote\b/.test(lower)) return "remote";
  if (/\bon[\s-]*site\b|work\s+from\s+office|\bwfo\b/.test(lower)) return "onsite";
  return null;
};

const cleanLocationText = (value: unknown): string | null => {
  const cleaned = cleanString(value, 300);
  if (!cleaned) return null;
  const result = cleaned
    .replace(/^[\s#>*•\-–—"“”]+/, "")
    .split(/\s*\*\s*/)[0]
    .replace(/[.]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  return result || null;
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

  const jobTitle = sanitizeJobTitle(fields.jobTitle);
  const location = cleanLocationText(fields.location);

  // A concrete city location with no hybrid/remote wording is an onsite
  // job — never leave it as a guessed "hybrid".
  let workMode = cleanWorkMode(fields.workMode);
  if (
    workMode === "hybrid" &&
    location &&
    !/^tbd$/i.test(location) &&
    !/\b(?:remote|hybrid)\b/i.test(location) &&
    !/\bhybrid\b/i.test(fields.employmentType ?? "")
  ) {
    workMode = "onsite";
  } else if (
    workMode === null &&
    location &&
    !/^tbd$/i.test(location) &&
    !/\b(?:remote|hybrid)\b/i.test(location)
  ) {
    workMode = "onsite";
  }

  return {
    jobTitle,
    jobCode: cleanString(fields.jobCode, 100),
    department: cleanString(fields.department, 200),
    employmentType: cleanString(fields.employmentType, 100),
    workMode,
    experienceMin,
    experienceMax,
    location,
    salaryMin,
    salaryMax,
    currency: cleanString(fields.currency, 10)?.toUpperCase() ?? null,
    skills: cleanSkills(fields.skills),
    education: cleanString(fields.education, 2_000),
    // Title may appear anywhere in the source (even last) — it belongs in
    // jobTitle only, never repeated inside body-text fields.
    responsibilities: removeTitleLine(
      cleanJdTextBlock(fields.responsibilities, 50_000),
      jobTitle
    ),
    requirements: removeTitleLine(
      cleanJdTextBlock(fields.requirements, 50_000),
      jobTitle
    ),
    description: removeTitleLine(
      cleanJdTextBlock(fields.description, 200_000),
      jobTitle
    ),
    companyName: cleanString(fields.companyName, 300),
    numberOfOpenings: cleanInteger(fields.numberOfOpenings),
    benefits: cleanJdTextBlock(fields.benefits, 50_000),
  };
};

/**
 * AI is the placement authority: when AI parsing succeeds, its field
 * assignment is used as-is. Rule-based fields never override or fill in
 * AI fields (the AI returning null means "not in the JD"). The only
 * exceptions are jobTitle (a job cannot be created without a title) and
 * employmentType (a closed classification the rule parser reads only from
 * explicit Full-time/Permanent/Contract wording): if the AI title is
 * missing/invalid, or its employment type is empty, the rule-based value
 * is used.
 */
const mergeFields = (
  preferred: NormalizedJobDescriptionFields,
  fallback: NormalizedJobDescriptionFields
): NormalizedJobDescriptionFields => ({
  jobTitle: preferred.jobTitle ?? fallback.jobTitle,
  jobCode: preferred.jobCode,
  department: preferred.department,
  employmentType: preferred.employmentType ?? fallback.employmentType,
  workMode: preferred.workMode,
  experienceMin: preferred.experienceMin,
  experienceMax: preferred.experienceMax,
  location: preferred.location,
  salaryMin: preferred.salaryMin,
  salaryMax: preferred.salaryMax,
  currency: preferred.currency,
  skills: preferred.skills,
  education: preferred.education,
  responsibilities: preferred.responsibilities,
  requirements: preferred.requirements,
  description: preferred.description,
  companyName: preferred.companyName,
  numberOfOpenings: preferred.numberOfOpenings,
  benefits: preferred.benefits,
});

const hasAnyExtractedField = (
  fields: NormalizedJobDescriptionFields
): boolean =>
  JOB_DESCRIPTION_FIELD_NAMES.some((field) => {
    const value = fields[field];
    return value !== null && !(Array.isArray(value) && value.length === 0);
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

  // AI-first: AI reads the JD and decides field placement. Rule-based
  // extraction runs only as backup (AI not configured / failed / empty),
  // plus the jobTitle gap-fill in mergeFields.
  if (USE_AI_PARSING) {
    if (rawJdText.length > MAX_AI_JOB_DESCRIPTION_CHARS) {
      warnings.push(
        "The job description was truncated before AI parsing to stay within provider limits."
      );
    }

    if (aiClient.isConfigured()) {
      try {
        const aiFields = normalizeFields(await aiClient.extract(rawJdText));
        if (hasAnyExtractedField(aiFields)) {
          fields = mergeFields(aiFields, ruleFields);
          aiUsed = true;
        } else {
          warnings.push(
            "AI parsing returned no fields. Rule-based extraction was used instead."
          );
        }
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
  } else {
    warnings.push(
      "AI parsing disabled. Rule-based extraction used."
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
