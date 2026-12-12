import { extractSkillMentions } from "../ats/skills";
import type { JobDescriptionExtractedFields } from "../validators/jobDescription.validator";

const SECTION_LABELS = {
  responsibilities: [
    "responsibilities",
    "key responsibilities",
    "roles and responsibilities",
    "job responsibilities",
    "duties",
    "key duties",
    "job duties",
    "what you will do",
    "what you'll do",
  ],
  requirements: [
    "requirements",
    "required qualifications",
    "qualifications",
    "minimum qualifications",
    "must have",
    "must-have",
    "skills required",
    "what we are looking for",
    "what we're looking for",
    "candidate requirements",
  ],
  benefits: [
    "benefits",
    "perks",
    "what we offer",
    "why join us",
    "compensation and benefits",
    "employee benefits",
  ],
  description: [
    "job description",
    "role description",
    "about the role",
    "role overview",
    "position overview",
    "position summary",
    "job summary",
    "overview",
    "summary",
  ],
  education: [
    "education",
    "educational qualifications",
    "academic qualifications",
    "education requirements",
    "academic requirements",
  ],
} as const;

const METADATA_LABELS = [
  "job title",
  "position",
  "role",
  "designation",
  "job code",
  "job id",
  "job reference",
  "department",
  "team",
  "employment type",
  "job type",
  "location",
  "work location",
  "salary",
  "compensation",
  "experience",
  "company",
  "company name",
  "organization",
  "number of openings",
  "openings",
];

const STOP_LABELS = [
  ...new Set([
    ...Object.values(SECTION_LABELS).flat(),
    ...METADATA_LABELS,
  ]),
].sort((a, b) => b.length - a.length);

const MAX_SECTION_CHARS = 50_000;
const MAX_DESCRIPTION_CHARS = 200_000;

const cap = (value: string | null | undefined, maxLength: number): string | null => {
  if (typeof value !== "string") return null;

  const trimmed = value.replace(/\s+/g, " ").trim();
  return trimmed ? trimmed.slice(0, maxLength) : null;
};

const cleanLine = (line: string): string =>
  line.replace(/^[\s#>*•●▪◦\-–—]+/, "").trim();

const toLines = (text: string): string[] =>
  text
    .split(/\r?\n/)
    .map(cleanLine)
    .filter((line) => line.length > 0);

const labelValue = (lines: string[], labels: string[]): string | null => {
  for (let index = 0; index < lines.length; index += 1) {
    const line = lines[index];
    const lower = line.toLowerCase();

    for (const label of labels) {
      const isMatch =
        lower === label ||
        lower === `${label}:` ||
        lower.startsWith(`${label}:`) ||
        lower.startsWith(`${label} -`) ||
        lower.startsWith(`${label} –`) ||
        lower.startsWith(`${label} —`);

      if (!isMatch) continue;

      const inlineValue = line
        .slice(label.length)
        .replace(/^[\s:–—-]+/, "")
        .trim();
      if (inlineValue) return inlineValue;

      const nextLine = lines.slice(index + 1).find(Boolean);
      if (nextLine) return nextLine;
    }
  }

  return null;
};

const matchSectionHeading = (
  line: string,
  labels: readonly string[]
): string | undefined => {
  const lower = line.toLowerCase();

  for (const label of labels) {
    if (lower === label || lower === `${label}:`) return "";
    if (lower.startsWith(`${label}:`)) {
      return line.slice(label.length + 1).trim();
    }
    if (
      lower.startsWith(`${label} -`) ||
      lower.startsWith(`${label} –`) ||
      lower.startsWith(`${label} —`)
    ) {
      return line.slice(label.length + 1).trim();
    }
  }

  return undefined;
};

const isStopHeading = (line: string): boolean =>
  matchSectionHeading(line, STOP_LABELS) !== undefined;

const findSection = (
  lines: string[],
  labels: readonly string[],
  maxLength: number
): string | null => {
  for (let index = 0; index < lines.length; index += 1) {
    const inlineValue = matchSectionHeading(lines[index], labels);
    if (inlineValue === undefined) continue;

    const collected = inlineValue ? [inlineValue] : [];

    for (let nextIndex = index + 1; nextIndex < lines.length; nextIndex += 1) {
      const nextLine = lines[nextIndex];
      if (isStopHeading(nextLine)) break;

      collected.push(nextLine);
      if (collected.join("\n").length >= maxLength) break;
    }

    const section = collected.join("\n").trim();
    if (section) return section.slice(0, maxLength);
  }

  return null;
};

const TITLE_PREFIX_RE =
  /^(?:(?:we\s+are\s+|we're\s+)?(?:looking\s+for(?:\s+(?:a|an|the|role\s+of))?|hiring(?:\s+for)?(?:\s+a|an)?|urgent(?:ly)?\s+(?:requirement|opening|hiring)(?:\s+for)?|requirement\s+for(?:\s+a|an)?|opening(?:s)?\s+for(?:\s+a|an)?|need(?:ed|ing)?\s+(?:a|an)?|vacancy\s+for(?:\s+a|an)?|vacancies\s+for(?:\s+a|an)?|position\s+for(?:\s+a|an)?|search(?:ing)?\s+for(?:\s+a|an)?|as\s+(?:a|an)\s+|(?:\w{2,6}\s+)?(?:as\s+a|as\s+an|for\s+a|for\s+an)|(?:job\s+)?title\s*[:：]\s*[:：]?)\s*)/i;

const stripTitlePrefix = (line: string): string => {
  const match = TITLE_PREFIX_RE.exec(line);
  let cleaned = match ? line.slice(match[0].length).trim() : line;
  
  // Remove markdown formatting (asterisks, underscores)
  cleaned = cleaned
    .replace(/\*+/g, '')  // Remove bold/italic asterisks
    .replace(/_+/g, '')   // Remove bold/italic underscores
    .replace(/\s+/g, ' ') // Normalize whitespace
    .trim();
  
  // Extract only the title part before first comma or long clause
  // Job titles should be concise, not full sentences
  const commaIndex = cleaned.indexOf(',');
  if (commaIndex > 0 && commaIndex < 100) {
    cleaned = cleaned.slice(0, commaIndex).trim();
  }
  
  // Also stop at common separators that indicate description starts
  const separators = [' - you ', ' – you ', ' — you ', '. You ', ', you '];
  for (const sep of separators) {
    const sepIndex = cleaned.toLowerCase().indexOf(sep.toLowerCase());
    if (sepIndex > 10) {  // Must have at least some title before separator
      cleaned = cleaned.slice(0, sepIndex).trim();
      break;
    }
  }
  
  // Remove trailing punctuation
  cleaned = cleaned.replace(/[,;:–—-]+$/, '').trim();
  
  return cleaned;
};

const extractTitle = (lines: string[]): string | null => {
  const labeled = labelValue(lines, [
    "job title",
    "position title",
    "position",
    "role title",
    "role",
    "designation",
  ]);
  if (labeled) {
    const cleaned = stripTitlePrefix(labeled);
    // Enforce maximum length of 100 characters for job titles
    return cap(cleaned, 100);
  }

  for (const line of lines.slice(0, 8)) {
    if (line.length > 120) continue;
    if (/[.!?]$/.test(line)) continue;
    if (/^(job description|description|about|overview|summary|requirements|responsibilities)\b/i.test(line)) {
      continue;
    }
    if (/\b(company|location|salary|experience|employment)\s*:/i.test(line)) {
      continue;
    }
    if (!/[a-z]/i.test(line)) continue;

    // Try cleaning first, then check word count
    const cleaned = stripTitlePrefix(line);
    const wordCount = cleaned.split(/\s+/).length;
    
    // Job titles are typically 2-10 words after cleaning
    if (wordCount <= 12 && cleaned.length >= 3) {
      // Enforce maximum length of 100 characters for job titles
      return cap(cleaned, 100);
    }
  }

  return null;
};

const canonicalEmploymentType = (value: string): string => {
  const lower = value.toLowerCase();

  if (/contract\s*(?:-|to)\s*hire|c2h/.test(lower)) {
    return "Contract-to-hire";
  }
  if (/intern/.test(lower)) return "Internship";
  if (/full[\s-]*time/.test(lower)) return "Full-time";
  if (/part[\s-]*time/.test(lower)) return "Part-time";
  if (/permanent/.test(lower)) return "Permanent";
  if (/contract/.test(lower)) return "Contract";
  if (/temporary|\btemp\b/.test(lower)) return "Temporary";
  if (/freelance/.test(lower)) return "Freelance";
  if (/volunteer/.test(lower)) return "Volunteer";

  return value;
};

const extractEmploymentType = (
  text: string,
  lines: string[]
): string | null => {
  const labeled = labelValue(lines, [
    "employment type",
    "job type",
    "type of employment",
    "work type",
    "contract type",
  ]);
  if (labeled) {
    return cap(canonicalEmploymentType(labeled), 100);
  }

  const match = text.match(
    /\b(full[\s-]*time|part[\s-]*time|permanent|contract[\s-]*to[\s-]*hire|contract|temporary|intern(?:ship)?|freelance)\b/i
  );

  return match ? cap(canonicalEmploymentType(match[1]), 100) : null;
};

const extractExperience = (
  text: string
): { minimum: number; maximum: number | null } | null => {
  // Priority 1: Range with dash/to (e.g., "3-5 years", "3 to 5 years")
  const range = text.match(
    /(\d+(?:\.\d+)?)\s*(?:-|–|—|to)\s*(\d+(?:\.\d+)?)\s*\+?\s*(?:years?|yrs?)\b/i
  );
  if (range) {
    const first = Number(range[1]);
    const second = Number(range[2]);
    if (Number.isFinite(first) && Number.isFinite(second) && first !== second) {
      return {
        minimum: Math.min(first, second),
        maximum: Math.max(first, second),
      };
    }
  }

  // Priority 2: Plus sign (e.g., "6+ years", "5 + years")
  const plus = text.match(
    /(\d+(?:\.\d+)?)\s*\+\s*(?:years?|yrs?)\b/i
  );
  if (plus) {
    const value = Number(plus[1]);
    if (Number.isFinite(value)) return { minimum: value, maximum: null };
  }

  // Priority 3: "At least", "minimum of" (e.g., "minimum 5 years")
  const minimum = text.match(
    /(?:at least|minimum(?: of)?|min\.?)\s*(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\b/i
  );
  if (minimum) {
    const value = Number(minimum[1]);
    if (Number.isFinite(value)) return { minimum: value, maximum: null };
  }

  // Priority 4: Single value with "years of experience" (e.g., "5 years experience")
  // Return as single value (minimum = maximum) to preserve the exact meaning
  const single = text.match(
    /(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\s+(?:of\s+)?(?:relevant\s+|professional\s+|hands[- ]on\s+)?experience\b/i
  );
  if (single) {
    const value = Number(single[1]);
    // If it's a single value without range indicators, treat it as exact experience
    if (Number.isFinite(value)) {
      return { minimum: value, maximum: value };
    }
  }

  return null;
};

const salaryKeywords =
  /\b(salary|compensation|ctc|package|pay range|remuneration|annual pay|base pay|budget)\b/i;

const detectCurrency = (line: string): string | null => {
  const code = line.match(
    /\b(USD|EUR|GBP|INR|CAD|AUD|SGD|AED|JPY|CHF)\b/i
  );
  if (code) return code[1].toUpperCase();

  if (line.includes("₹")) return "INR";
  if (line.includes("$")) return "USD";
  if (line.includes("€")) return "EUR";
  if (line.includes("£")) return "GBP";

  return null;
};

const parseAmount = (
  rawNumber: string,
  hasKiloSuffix: string | undefined,
  tail: string | undefined
): number | null => {
  const base = Number(rawNumber.replace(/,/g, ""));
  if (!Number.isFinite(base)) return null;

  let value = base;
  if (hasKiloSuffix) value *= 1_000;
  if (tail && /lpa|lakh|lac/i.test(tail)) value *= 100_000;

  return Math.round(value * 100) / 100;
};

const extractSalary = (
  lines: string[]
): { minimum: number; maximum: number | null; currency: string | null } | null => {
  const salaryLine = lines.find((line) => salaryKeywords.test(line));
  if (!salaryLine) return null;

  const amountToken =
    "(?:[₹$€£]\\s*)?(\\d[\\d,]*(?:\\.\\d+)?)\\s*([kK])?";
  const range = new RegExp(
    `${amountToken}\\s*(?:-|–|—|to)\\s*${amountToken}\\s*(lpa|lakhs?|lacs?)?`,
    "i"
  ).exec(salaryLine);

  if (range) {
    const minimum = parseAmount(range[1], range[2], range[5]);
    const maximum = parseAmount(range[3], range[4], range[5]);
    if (minimum !== null && maximum !== null) {
      return {
        minimum: Math.min(minimum, maximum),
        maximum: Math.max(minimum, maximum),
        currency: detectCurrency(salaryLine),
      };
    }
  }

  const single = new RegExp(
    `${amountToken}\\s*(lpa|lakhs?|lacs?)?`,
    "i"
  ).exec(salaryLine);
  if (!single) return null;

  const minimum = parseAmount(single[1], single[2], single[3]);
  if (minimum === null) return null;

  return {
    minimum,
    maximum: null,
    currency: detectCurrency(salaryLine),
  };
};

const extractEducation = (text: string, lines: string[]): string | null => {
  const section = findSection(lines, SECTION_LABELS.education, 2_000);
  if (section) return section;

  const match = text.match(
    /[^\n.!?]*(?:bachelor|master|degree|diploma|b\.?tech|m\.?tech|mba|ph\.?d)[^\n.!?]*[.!?]?/i
  );

  return match ? cap(cleanLine(match[0]), 2_000) : null;
};

const hasStandaloneAlias = (text: string, alias: string): boolean =>
  new RegExp(
    `(^|[^a-z0-9.+#])${alias.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}($|[^a-z0-9.+#])`,
    "i"
  ).test(text);

const extractSkills = (text: string): string[] =>
  extractSkillMentions(text)
    .filter((skill) => {
      // "js" is an alias for JavaScript, but it also appears inside "Node.js".
      // Only keep JavaScript when the text explicitly mentions JS on its own.
      if (skill === "JavaScript") {
        return (
          /\bjavascript\b/i.test(text) ||
          hasStandaloneAlias(text, "js") ||
          hasStandaloneAlias(text, "ecmascript") ||
          hasStandaloneAlias(text, "es6")
        );
      }

      if (skill === "TypeScript") {
        return /\btypescript\b/i.test(text) || hasStandaloneAlias(text, "ts");
      }

      // "go" is a common verb. Require explicit Go/Golang context.
      if (skill === "Go" || skill === "Golang") {
        return (
          /\bgolang\b/i.test(text) ||
          /\bgo\b[^.\n]{0,40}\b(?:developer|engineer|programming|language|services?)\b/i.test(
            text
          ) ||
          /\b(?:experience|proficiency|knowledge|skills?)\b[^.\n]{0,40}\bgo\b/i.test(
            text
          )
        );
      }

      return true;
    })
    .slice(0, 200);

const extractOpenings = (text: string): number | null => {
  const patterns = [
    /\b(\d{1,5})\s+(?:openings?|positions?|vacancies|seats?)\b/i,
    /(?:openings?|positions?|vacancies)\s*[:\-]\s*(\d{1,5})\b/i,
  ];

  for (const pattern of patterns) {
    const match = text.match(pattern);
    if (!match) continue;

    const value = Number(match[1]);
    if (Number.isInteger(value) && value > 0) return value;
  }

  return null;
};

/**
 * Deterministic JD field extraction used when AI parsing is unavailable or
 * fails. It only copies information that is explicitly present in the text and
 * returns null for anything it cannot find.
 */
export const extractJobDescriptionFieldsWithRules = (
  text: string
): JobDescriptionExtractedFields => {
  const lines = toLines(text);
  const experience = extractExperience(text);
  const salary = extractSalary(lines);

  return {
    jobTitle: extractTitle(lines),
    jobCode: cap(
      labelValue(lines, [
        "job code",
        "job id",
        "job reference",
        "reference",
        "requisition id",
        "req id",
        "req no",
        "posting id",
      ]),
      100
    ),
    department: cap(
      labelValue(lines, [
        "department",
        "team",
        "function",
        "business unit",
        "division",
      ]),
      200
    ),
    employmentType: extractEmploymentType(text, lines),
    experienceMin: experience?.minimum ?? null,
    experienceMax: experience?.maximum ?? null,
    location: cap(
      labelValue(lines, [
        "location",
        "work location",
        "job location",
        "base location",
        "office location",
        "city",
      ]) ??
        lines
          .slice(0, 20)
          .find((line) => /^(remote|hybrid|onsite|on-site)$/i.test(line)),
      300
    ),
    salaryMin: salary?.minimum ?? null,
    salaryMax: salary?.maximum ?? null,
    currency: salary?.currency ?? null,
    skills: extractSkills(text),
    education: extractEducation(text, lines),
    responsibilities: findSection(
      lines,
      SECTION_LABELS.responsibilities,
      MAX_SECTION_CHARS
    ),
    requirements: findSection(
      lines,
      SECTION_LABELS.requirements,
      MAX_SECTION_CHARS
    ),
    description: findSection(
      lines,
      SECTION_LABELS.description,
      MAX_DESCRIPTION_CHARS
    ),
    companyName: cap(
      labelValue(lines, [
        "company name",
        "company",
        "organization",
        "organisation",
        "employer",
        "client",
      ]),
      300
    ),
    numberOfOpenings: extractOpenings(text),
    benefits: findSection(lines, SECTION_LABELS.benefits, MAX_SECTION_CHARS),
  };
};
