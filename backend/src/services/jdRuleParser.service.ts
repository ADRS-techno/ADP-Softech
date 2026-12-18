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
    "your responsibilities",
    " responsibilities",
    "key responsibilities",
    "core responsibilities",
    "main responsibilities",
    "primary responsibilities",
    "day-to-day responsibilities",
    "role responsibilities",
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
    "your qualifications",
    " requirements",
    "ideal qualifications",
    "essential requirements",
    "key requirements",
    "non-negotiable requirements",
    "technical requirements",
    "hard requirements",
  ],
  benefits: [
    "benefits",
    "perks",
    "what we offer",
    "why join us",
    "compensation and benefits",
    "employee benefits",
    "our benefits",
    "what you'll get",
    "what we provide",
    "employment benefits",
    "total rewards",
    "rewards and benefits",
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
    "about us",
    "company overview",
    "company summary",
    "position description",
  ],
  education: [
    "education",
    "educational qualifications",
    "academic qualifications",
    "education requirements",
    "academic requirements",
    "academic background",
    "educational background",
  ],
  skills: [
    "skills",
    "skill set",
    "skillset",
    "mandatory skills",
    "required skills",
    "required technical skills",
    "technical skills",
    "preferred skills",
    "desired skills",
    "key skills",
    "core skills",
    "primary skills",
    "secondary skills",
    "essential skills",
    "additional skills",
    "optional skills",
    "must have skills",
    "must-have skills",
    "good to have",
    "nice to have",
    "should have",
    "skills & qualifications",
    "skills and qualifications",
    "key requirement",
    "screening criteria",
    "important screening criteria",
    "candidate submission details",
    "leadership & collaboration",
    "leadership & soft skills",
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
  "work mode",
  "deployment type",
  "deployment",
  "mode of work",
  "location type",
  "salary",
  "compensation",
  "ctc",
  "budget",
  "rate",
  "experience",
  "company",
  "company name",
  "organization",
  "client",
  "number of openings",
  "openings",
  "start date",
  "joining date",
  "notice period",
  "shift",
  "shift timing",
  "shift timings",
  "time zone",
  "timezone",
  "duration",
  "contract duration",
  "engagement",
  "engagement type",
  "domain",
  "rounds of interview",
  "interview rounds",
  "additional information",
  "skills",
  "skill",
  "skill set",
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
  line
    .replace(/^[\s#>*•●▪◦"“”\-–—]+/, "") // Remove leading markers and quotes
    .replace(/[\s*"”]+$/, "") // Remove trailing spaces, asterisks and quotes
    .trim();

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

/**
 * Extract a section as a structured list of items (bullets/numbered).
 * Used for responsibilities and requirements.
 */
const extractSectionList = (
  lines: string[],
  labels: readonly string[],
  maxLength: number
): string[] | null => {
  for (let index = 0; index < lines.length; index += 1) {
    const inlineValue = matchSectionHeading(lines[index], labels);
    if (inlineValue === undefined) continue;

    const collected: string[] = [];
    const currentSectionStart = inlineValue ? index : index + 1;

    for (let nextIndex = currentSectionStart; nextIndex < lines.length; nextIndex += 1) {
      const nextLine = lines[nextIndex];
      if (isStopHeading(nextLine)) break;

      // Normalize the line content
      const cleaned = cleanLine(nextLine);
      if (!cleaned) continue;

      // Check if this looks like a list item (bullet points, numbers, dashes)
      const isListItem = /^[-•●*○◦▪▫»–—]\s+/.test(cleaned) ||
                        /^\d+[.)]\s+/.test(cleaned) ||
                        cleaned.length < 300; // Reasonable line length

      if (isListItem) {
        // Remove the bullet/number prefix
        const content = cleaned.replace(/^[-•●*○◦▪▫»–—]\s+/, "")
                              .replace(/^\d+[.)]\s+/, "")
                              .trim();
        if (content) {
          collected.push(content);
        }
      } else if (collected.length > 0 && cleaned.length < 200) {
        // Continue adding if it's a continuation (sub-point)
        collected.push(cleaned);
      } else if (collected.length > 0) {
        // Stop if we hit a paragraph after list items
        break;
      }
    }

    if (collected.length > 0) {
      // Join and trim to max length
      const joined = collected.slice(0, 50).join('\n');
      if (joined.length > 0) {
        return collected.slice(0, 50);
      }
    }
  }

  return null;
};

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
  /^(?:(?:we\s+are\s+|we're\s+)?(?:looking\s+for(?:\s+(?:a|an|the))?(?:\s+roles?\s+of)?|hiring(?:\s+for)?(?:\s+a|an)?|urgent(?:ly)?\s+(?:requirement|opening|hiring)(?:\s+for)?|requirement\s+for(?:\s+a|an)?|opening(?:s)?\s+for(?:\s+a|an)?|need(?:ed|ing)?\s+(?:a|an)?|vacancy\s+for(?:\s+a|an)?|vacancies\s+for(?:\s+a|an)?|position\s+for(?:\s+a|an)?|search(?:ing)?\s+for(?:\s+a|an)?|as\s+(?:a|an)\s+|(?:\w{2,6}\s+)?(?:as\s+a|as\s+an|for\s+a|for\s+an)|(?:job\s+)?title\s*[:：]\s*[:：]?|(?:job\s+description|jd)\s*[:：\-–—]\s*)\s*)/i;

const stripTitlePrefix = (line: string): string => {
  const match = TITLE_PREFIX_RE.exec(line);
  let cleaned = match ? line.slice(match[0].length).trim() : line;
  
  // Remove markdown formatting (asterisks, underscores)
  cleaned = cleaned
    .replace(/\*+/g, '')  // Remove bold/italic asterisks
    .replace(/_+/g, '')   // Remove bold/italic underscores
    .replace(/\s+/g, ' ') // Normalize whitespace
    .trim();
  
  // Only truncate at a comma when what follows looks like metadata
  // (experience, location, salary, ...), never for a plain title such as
  // "Qualified CA, NetSuite Finance Consultant".
  const commaIndex = cleaned.indexOf(',');
  if (commaIndex > 0 && commaIndex < 100) {
    const afterComma = cleaned.slice(commaIndex + 1).trim().toLowerCase();
    if (
      /\d+\s*\+?\s*(?:years?|yrs?)\b/.test(afterComma) ||
      /^(immediate|urgent|remote|hybrid|onsite|on-site|ctc|salary|budget|based|location|experience)\b/.test(
        afterComma
      )
    ) {
      cleaned = cleaned.slice(0, commaIndex).trim();
    }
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
  
  // Cut dangling sentence fragments: "…(Angular) , you will be",
  // "…6-12 months, will be based in Hyderabad"
  cleaned = cleaned
    .replace(/,?\s*\byou\s+will\s+be\b.*$/i, "")
    .replace(/,?\s*\bwill\s+be\s+(based|responsible|working|located)\b.*$/i, "")
    .trim();

  // Remove trailing punctuation
  cleaned = cleaned.replace(/[,;:–—-]+$/, '').trim();
  
  return cleaned;
};

/**
 * Common greeting patterns that should never be extracted as job titles
 */
const GREETING_PATTERNS = [
  /^good\s+(morning|afternoon|evening|day)/i,
  /^hello\b/i,
  /^hi\s+(team|there|all|everyone)/i,
  /^dear\s+(hiring|team|sir|madam|all)/i,
  /^greetings\b/i,
  /^hey\s+(there|team|all)/i,
];

/**
 * Check if a string looks like a greeting
 */
const isGreeting = (text: string): boolean => {
  const trimmed = text.trim().toLowerCase();
  return GREETING_PATTERNS.some((pattern) => pattern.test(trimmed));
};

/**
 * Lines that carry metadata rather than a job title. Without this a line
 * like "Exp: 6yrs+" (short, no terminal punctuation) becomes the title.
 */
const TITLE_SKIP_LINE_RE =
  /^(?:deployment(?:\s+type)?|mode\s+of\s+work|location\s+type|engagement(?:\s+type)?|domain|contract\s+duration|start\s+date|joining\s+date|exp(?:erience)?|location|work\s+location|salary|ctc|budget|rate|compensation|pay|skills?|skill\s*set|(?:mandatory|required|preferred|desired|key|core|primary|secondary|essential|additional|optional|technical|soft|must[\s-]+have|nice[\s-]+to[\s-]+have|good[\s-]+to[\s-]+have)\s+(?:skills?|qualifications?|requirements?|competencies|capabilities|criteria)|nice\s+to\s+have|good\s+to\s+have|must[\s-]+have|should\s+have|qualifications?|education|eligibility|department|company|employment|job\s+type|shift(?:\s+timings?)?|timings?|time\s*zone|duration|notice\s+period|openings?|positions?|work\s+mode|role\s+type|vacancies|rounds?\s+of\s+interview|interview\s+rounds?|additional\s+information|screening\s+criteria|candidate\s+submission|hiring\s+for\s+\d|about|jd)\b/i;

const NON_TITLE_HEADING_RE =
  /^(?:(?:mandatory|required|preferred|desired|key|core|primary|secondary|essential|additional|optional|technical|soft|must[\s-]+have|nice[\s-]+to[\s-]+have|good[\s-]+to[\s-]+have)\s+(?:skills?|qualifications?|requirements?|competencies|capabilities|criteria)|skills?\s+(?:required|preferred|set|matrix|summary)|skills?|skill\s*set|nice\s+to\s+have|good\s+to\s+have|must[\s-]+have|should\s+have|(?:key|core|main|primary|role|job)?\s*(?:responsibilities|requirements|qualifications?|duties|benefits|perks)|(?:job|role|position)\s+(?:description|summary|overview)|about(?:\s+(?:the\s+role|the\s+project|us|company))?|overview|summary|education|eligibility|additional\s+information|screening\s+criteria|candidate\s+submission\s+details|leadership\s*&?\s*(?:collaboration|soft\s+skills))\s*(?:\([^)]*\))?\s*:?$/i;

const NON_TITLE_BULLET_START_RE =
  /^(?:ability\s+to|strong\s+(?:knowledge|understanding|experience|proficiency|hands[- ]on|verbal|communication|sense)|hands[- ]on\s+experience|experience\s+(?:in|with|of)\b|knowledge\s+of\b|proficiency\s+in\b|familiarity\s+with\b|understanding\s+of\b|good\s+knowledge\s+of\b|working\s+knowledge\s+of\b|giving\s+|please\s+(?:find|share|note)\b)/i;

/**
 * Return true when a candidate title is actually a section heading
 * (e.g. "Mandatory Skills", "Required Skills", "Nice to Have"), a
 * metadata label ("Start Date: ..."), a greeting, or a generic word.
 */
export const isNonTitleHeadingOrMetadata = (text: string): boolean => {
  const trimmed = text.trim();
  if (!trimmed || trimmed.length < 3) return true;
  if (isGreeting(trimmed)) return true;
  if (/^(job|title|position|role|opening|vacancy|description)$/i.test(trimmed)) {
    return true;
  }

  const withoutParens = trimmed.replace(/\s*\([^)]*\)\s*:?$/, "").trim();
  if (
    NON_TITLE_HEADING_RE.test(trimmed) ||
    isStopHeading(trimmed) ||
    (withoutParens.length > 0 && isStopHeading(withoutParens))
  ) {
    return true;
  }

  if (
    /\b(company|location|salary|experience|employment|deployment|work\s+mode|job\s+type|engagement|domain|duration|start\s+date|joining\s+date|notice\s+period|shift|timings?|rate|budget)\s*[:：]/i.test(
      trimmed
    )
  ) {
    return true;
  }

  return false;
};

const ROLE_NOUNS_RE =
  "Developer|Engineer|Architect|Analyst|Consultant|Manager|Lead|Specialist|Administrator|Designer|Scientist|Coordinator|Director|Programmer|Technician|Associate|Executive";

const normalizeExtractedRolePhrase = (raw: string): string =>
  raw
    .replace(/-focused\b/gi, "")
    .replace(/\s+/g, " ")
    .trim()
    .replace(/\b(developers?|engineers?|architects?|analysts?|consultants?|managers?|leads?|specialists?|administrators?|designers?|scientists?|coordinators?|directors?|programmers?|technicians?|associates?|executives?)\b/gi, (word) => {
      const singular = word.replace(/s$/i, "");
      return singular.charAt(0).toUpperCase() + singular.slice(1).toLowerCase();
    })
    .replace(/^(backend|back[- ]end|frontend|front[- ]end|full[- ]?stack|software|devops|cloud|data|ml|ai|qa|test|automation|mobile|android|ios|security|cybersecurity|network|systems?|platform|site\s+reliability|sre|database|ui\/ux)\b/i, (prefix) => {
      const lower = prefix.toLowerCase();
      if (lower === "ai" || lower === "ml" || lower === "qa" || lower === "sre") {
        return lower.toUpperCase();
      }
      if (lower === "devops") return "DevOps";
      if (lower === "ios") return "iOS";
      if (lower === "ui/ux") return "UI/UX";
      if (/^full[- ]?stack$/.test(lower)) return "Full Stack";
      if (/^back[- ]?end$/.test(lower)) return "Backend";
      if (/^front[- ]?end$/.test(lower)) return "Frontend";
      return lower.charAt(0).toUpperCase() + lower.slice(1);
    });

export const extractRoleFromProse = (text: string): string | null => {
  const capitalized = text.match(
    new RegExp(
      `\\b(?:looking\\s+for|seeking|hiring)\\s+(?:an?\\s+)?(?:experienced\\s+|skilled\\s+|strong\\s+)?([A-Z][A-Za-z0-9.+/#&\\s-]{2,60}?\\b(?:${ROLE_NOUNS_RE}))\\b`
    )
  );
  if (capitalized) {
    const candidate = capitalized[1].trim().replace(/\s+/g, " ");
    if (!isNonTitleHeadingOrMetadata(candidate) && !TITLE_SKIP_LINE_RE.test(candidate)) {
      return cap(candidate, 100);
    }
  }

  const specialized = text.match(
    /\b(?:looking\s+for|seeking|hiring|need)\s+(?:an?\s+)?(?:experienced\s+|skilled\s+|strong\s+|senior\s+|lead\s+)?((?:backend|back[- ]end|frontend|front[- ]end|full[- ]?stack|software|devops|cloud|data|ml|ai|qa|test|automation|mobile|android|ios|security|cybersecurity|network|systems?|platform|site\s+reliability|sre|database|ui\/ux)(?:[- ]focused)?\s+(?:engineers?|developers?|architects?|analysts?|consultants?|managers?|leads?|specialists?|administrators?|designers?|scientists?))\b/i
  );
  if (specialized) {
    const candidate = normalizeExtractedRolePhrase(specialized[1]);
    if (!isNonTitleHeadingOrMetadata(candidate) && !TITLE_SKIP_LINE_RE.test(candidate)) {
      return cap(candidate, 100);
    }
  }

  return null;
};

const tryExtractTitleCandidate = (line: string): string | null => {
  if (line.length > 120) return null;
  if (/[.!?]$/.test(line)) return null;
  if (isGreeting(line)) return null;
  if (!/[a-z]/i.test(line)) return null;

  // Allow explicit "Job Description - <Title>" / "JD: <Title>" prefixes
  // to unwrap into <Title>, while skipping plain metadata/section lines.
  const hasExplicitJdTitlePrefix = /^(?:job\s+description|jd)\s*[:：\-–—]\s*\S/i.test(line);
  if (!hasExplicitJdTitlePrefix) {
    if (TITLE_SKIP_LINE_RE.test(line)) return null;
    if (/^\d+(?:\.\d+)?\s*\+?\s*(?:years?|yrs?)\b/i.test(line)) return null;
    if (isNonTitleHeadingOrMetadata(line)) return null;
    if (NON_TITLE_BULLET_START_RE.test(line)) return null;
    if (
      /^(job description|description|about|overview|summary|requirements|responsibilities|key\s+responsibilities|key\s+requirements|qualifications?|duties|benefits|perks)\b/i.test(
        line
      )
    ) {
      return null;
    }
    if (
      /\b(company|location|salary|experience|employment|deployment|work\s+mode|job\s+type|engagement|domain|duration|start\s+date|joining\s+date|notice\s+period|shift|timings?)\s*:/i.test(
        line
      )
    ) {
      return null;
    }
  }

  const cleaned = stripTitlePrefix(line);
  if (isNonTitleHeadingOrMetadata(cleaned)) return null;
  if (TITLE_SKIP_LINE_RE.test(cleaned)) return null;
  if (NON_TITLE_BULLET_START_RE.test(cleaned)) return null;

  const wordCount = cleaned.split(/\s+/).length;
  if (wordCount <= 12 && cleaned.length >= 3) {
    return cap(cleaned, 100);
  }
  return null;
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

    // A greeting/generic/heading labeled value means "no title here" — keep
    // scanning the following lines instead of giving up entirely.
    if (!isNonTitleHeadingOrMetadata(cleaned) && !TITLE_SKIP_LINE_RE.test(cleaned)) {
      // Enforce maximum length of 100 characters for job titles
      return cap(cleaned, 100);
    }
  }

  for (const line of lines.slice(0, 8)) {
    const candidate = tryExtractTitleCandidate(line);
    if (candidate) return candidate;
    const proseCandidate = extractRoleFromProse(line);
    if (proseCandidate) return proseCandidate;
  }

  // Check opening prose ("We're looking for a Senior Fullstack Developer to...")
  // before falling back to trailing lines.
  const proseTitle = extractRoleFromProse(lines.slice(0, 12).join("\n"));
  if (proseTitle) return proseTitle;

  // Unlabeled titles may sit at the very end of the JD (footer/sign-off
  // style). Stop walking backwards if we cross into a section heading so
  // bullet items inside "Requirements" or "Nice to Have" aren't mistaken
  // for a footer title.
  for (const line of [...lines.slice(-6)].reverse()) {
    if (isStopHeading(line) || NON_TITLE_HEADING_RE.test(line)) break;
    const candidate = tryExtractTitleCandidate(line);
    if (candidate) return candidate;
  }

  // Finally check the rest of the JD body for explicit role phrases
  // (e.g. "Key Requirement: Looking for strong backend-focused engineers...").
  return extractRoleFromProse(lines.join("\n"));
};

const inferTitleFromSkills = (skills: string[], text: string): string | null => {
  if (skills.length === 0) return null;

  const lowerSkills = new Set(skills.map((s) => s.toLowerCase()));
  const hasFrontend =
    lowerSkills.has("react.js") ||
    lowerSkills.has("react") ||
    lowerSkills.has("angular") ||
    lowerSkills.has("vue.js");
  const hasBackend =
    lowerSkills.has("golang") ||
    lowerSkills.has("go") ||
    lowerSkills.has("java") ||
    lowerSkills.has("node.js") ||
    lowerSkills.has("python") ||
    lowerSkills.has(".net") ||
    lowerSkills.has("c#");

  if (/\bbackend[- ]focused\b/i.test(text) && hasBackend) {
    return "Backend Engineer";
  }
  if (hasFrontend && hasBackend) {
    return "Full Stack Engineer";
  }
  if (hasBackend) return "Backend Engineer";
  if (hasFrontend) return "Frontend Developer";
  if (lowerSkills.has("kubernetes") || lowerSkills.has("terraform") || lowerSkills.has("jenkins")) {
    return "DevOps Engineer";
  }
  if (lowerSkills.has("machine learning") || lowerSkills.has("artificial intelligence")) {
    return "AI/ML Engineer";
  }
  return "Software Engineer";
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

  // Priority 1b: unit before plus (e.g., "6yrs+", "6 years+", "Exp: 6+")
  const unitPlus = text.match(
    /(\d+(?:\.\d+)?)\s*(?:years?|yrs?)\s*\+/i
  );
  if (unitPlus) {
    const value = Number(unitPlus[1]);
    if (Number.isFinite(value)) return { minimum: value, maximum: null };
  }

  const expContextPlus = text.match(
    /\bexp(?:erience)?\b\s*[:\-–—*]*\s*(\d+(?:\.\d+)?)\s*\+/i
  );
  if (expContextPlus) {
    const value = Number(expContextPlus[1]);
    if (Number.isFinite(value)) return { minimum: value, maximum: null };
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
    /[^\n.!?]*(?:\b(?:bachelor|masters?|degree|diploma|b\.?tech|m\.?tech|mba|ph\.?d)\b)[^\n.!?]*[.!?]?/i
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

const cleanSkillToken = (raw: string): string =>
  raw
    .replace(/^[\s#>*•●▪◦"“”\-–—]+/, "")
    .replace(/^\d+[.)]\s+/, "")
    .replace(/[\s*"”]+$/, "")
    .replace(/[.]+$/, "")
    .trim();

const isPlausibleSkill = (skill: string): boolean => {
  if (skill.length < 2 || skill.length > 40) return false;
  if (/^\d/.test(skill)) return false;
  if (/\b(?:years?|yrs?)\b/i.test(skill)) return false;
  if (skill.split(/\s+/).length > 5) return false;
  return true;
};

const skillKey = (skill: string): string =>
  skill
    .trim()
    .toLowerCase()
    .replace(/["”]+$/, "")
    .replace(/\.js$/, "")
    .replace(/\.+$/, "");

const dedupeSkills = (skills: string[]): string[] => {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const skill of skills) {
    const cleaned = cleanSkillToken(skill);
    if (!isPlausibleSkill(cleaned)) continue;
    const key = skillKey(cleaned);
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
};

/**
 * Extract skills from explicit "Skills: X, Y, Z" lines (same line only —
 * never swallow the next section) plus known technologies mentioned after
 * "looking for"/"seeking".
 */
const extractSkillsFromText = (text: string): string[] => {
  const skills: string[] = [];

  const skillsLine =
    /^(?:required\s+)?(?:skills?|skill\s+set|tech(?:nologies?)?(?:\s+stack)?|technology\s+stack|stack|technologies|tools)\s*[:：\-–—]\s*(.+)$/i;
  for (const line of toLines(text)) {
    const match = line.match(skillsLine);
    if (!match) continue;
    for (const part of match[1].split(/[,•;|]/)) {
      const cleaned = cleanSkillToken(part);
      if (isPlausibleSkill(cleaned)) skills.push(cleaned);
    }
  }

  // Pattern 2: Look for technology mentions after "looking for" or " seeking"
  const seekingMatch = text.match(/(?:looking for|seeking|hiring)\b[^.\n]*?(?:(?:React|Node|Python|Java|JavaScript|TypeScript|AWS|Azure|GCP|SQL|MongoDB|Docker|Kubernetes)\b[^.\n]*?){1,}/gi);
  if (seekingMatch) {
    for (const match of seekingMatch) {
      const techWords = match.match(/(?:React|Node|Python|Java|JavaScript|TypeScript|AWS|Azure|GCP|SQL|MongoDB|Docker|Kubernetes|Go|Rust|C\+\+|C#|PHP|Ruby|Swift|Kotlin|Flutter|Angular|Vue|Next\.js|Express|Spring|Laravel|Django|Flask)\b/gi);
      if (techWords) {
        skills.push(...techWords.map(w => w.trim()).filter(s => s.length > 2));
      }
    }
  }

  return dedupeSkills(skills).slice(0, 50);
};

const workModeFromText = (value: string): string | null => {
  const lower = value.toLowerCase();
  const hasHybrid = /\bhybrid\b/.test(lower);
  const hasOnsite = /\b(on[\s-]*site|work\s+from\s+office|wfo)\b/.test(lower);
  // "(WFO/Hybrid)" means hybrid working, not a plain onsite job.
  if (hasHybrid && hasOnsite) return "hybrid";
  if (hasOnsite) return "onsite";
  if (hasHybrid) return "hybrid";
  if (/\bremote\b/.test(lower)) return "remote";
  return null;
};

/**
 * Deployment/work mode: explicit "Deployment Type:"/"Work Mode:" line
 * wins, then a standalone Remote/Hybrid/Onsite line, then the location
 * text. A concrete location (city, country) with no mode mentioned is an
 * onsite job — it must never be shown as Hybrid by default.
 */
const extractWorkMode = (
  lines: string[],
  location: string | null
): string | null => {
  const labeled = labelValue(lines, [
    "deployment type",
    "work mode",
    "mode of work",
    "working mode",
    "location type",
    "job mode",
  ]);
  if (labeled) {
    const mode = workModeFromText(labeled);
    if (mode) return mode;
  }

  const standalone = lines.find((line) =>
    /^(remote|hybrid|onsite|on-site|on\s+site)$/i.test(line.trim())
  );
  if (standalone) {
    const mode = workModeFromText(standalone);
    if (mode) return mode;
  }

  if (location) {
    const mode = workModeFromText(location);
    if (mode) return mode;
    if (location.trim() && !/^tbd$/i.test(location.trim())) return "onsite";
  }

  return null;
};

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
 * Lines that only carry metadata (labels + values). These are extracted
 * into their own structured fields, so they must not also show up inside
 * description/responsibilities/requirements body text.
 */
const UNNECESSARY_LINE_RE =
  /^(?:deployment(?:\s+type)?|engagement|domain|mode\s+of\s+work|location\s+type|exp(?:erience)?|location|work\s+location|job\s+location|base\s+location|salary|ctc|budget|compensation|pay(?:\s+range)?|package|role|position|job\s+title|title|designation|department|company(?:\s+name)?|client|employment\s+type|job\s+type|work\s+mode|shift|timings?|duration|notice\s+period|skills?|skill\s+set|openings?|number\s+of\s+openings|job\s+code|job\s+id|job\s+reference|email|phone|contact|bond)\b\s*[:\-–—*]/i;

const SIGNOFF_LINE_RE =
  /^(?:thanks(?:\s+you)?|thank\s+you|regards|best\s+regards|warm\s+regards|with\s+regards|cheers|sincerely|yours\s+truly)\b/i;

/**
 * Strip everything from a JD body block that is not job content:
 * greetings, sign-offs, separators, markdown emphasis, and metadata
 * lines (Exp:, Location:, Budget:, Skills:, Role:, ... whose values
 * already live in their own fields).
 */
export const cleanJdTextBlock = (
  value: string | null | undefined,
  maxLength: number
): string | null => {
  if (!value) return null;

  const rawLines = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const kept: string[] = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    if (/^[-=*_~]{3,}$/.test(line)) continue;
    if (isGreeting(line)) continue;
    if (UNNECESSARY_LINE_RE.test(line)) continue;
    if (SIGNOFF_LINE_RE.test(line)) {
      // Also drop a short trailing name line ("Thanks, / HR Team").
      const next = rawLines[i + 1];
      if (next && next.split(/\s+/).length <= 4 && !/[.!?]$/.test(next)) {
        i += 1;
      }
      continue;
    }
    kept.push(line);
  }

  const cleaned = kept
    .join("\n")
    .replace(/\*\*+/g, "")
    .replace(/__+/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return cleaned ? cleaned.slice(0, maxLength) : null;
};

const normalizeForTitleCompare = (value: string): string =>
  value
    .toLowerCase()
    .replace(/^(?:job\s+title|title|position|role|designation|post)\s*[:\-–—]\s*/, "")
    .replace(/[^a-z0-9]+/g, " ")
    .trim();

/**
 * Remove lines that are just the job title (bare or labelled) from a body
 * block. The title belongs in jobTitle only — wherever it appeared in the
 * JD, including at the very end — never repeated inside description text.
 */
export const removeTitleLine = (
  block: string | null | undefined,
  title: string | null | undefined
): string | null => {
  if (!block) return null;
  if (!title) return block;

  const titleKey = normalizeForTitleCompare(title);
  if (!titleKey) return block;

  const kept = block
    .split(/\r?\n/)
    .filter((line) => normalizeForTitleCompare(line) !== titleKey);

  const cleaned = kept.join("\n").trim();
  return cleaned || null;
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
  const skillsFromText = extractSkills(text);
  const additionalSkills = extractSkillsFromText(text);
  
  // Combine skills from various sources, avoiding duplicates
  // ("React" from a Skills: line vs canonical "React.js", case variants).
  const allSkills = dedupeSkills([...skillsFromText, ...additionalSkills]);

  const labelledDescription = cleanJdTextBlock(
    findSection(lines, SECTION_LABELS.description, MAX_DESCRIPTION_CHARS),
    MAX_DESCRIPTION_CHARS
  );
  // Unstructured JDs (WhatsApp forwards, plain prose) often have no
  // "Description"/"About" heading. Fall back to the cleaned full text so
  // the admin panel never creates a job with an empty public description,
  // and so only real job content (no greetings/metadata) is shown.
  const fallbackDescription = cleanJdTextBlock(
    lines.join("\n"),
    MAX_DESCRIPTION_CHARS
  );

  const title = extractTitle(lines) ?? inferTitleFromSkills(allSkills, text);
  // Title goes to jobTitle only, wherever it appeared in the JD.
  const description =
    removeTitleLine(labelledDescription, title) ??
    removeTitleLine(fallbackDescription, title);
  const responsibilities = removeTitleLine(
    cleanJdTextBlock(
      findSection(
        lines,
        SECTION_LABELS.responsibilities,
        MAX_SECTION_CHARS
      ),
      MAX_SECTION_CHARS
    ),
    title
  );
  const requirements = removeTitleLine(
    cleanJdTextBlock(
      extractSectionList(
        lines,
        SECTION_LABELS.requirements,
        50_000
      )?.join('\n') ?? findSection(
        lines,
        SECTION_LABELS.requirements,
        MAX_SECTION_CHARS
      ),
      MAX_SECTION_CHARS
    ),
    title
  );

  const location = cap(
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
  );

  return {
    jobTitle: title,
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
    workMode: extractWorkMode(lines, location) as
      | "remote"
      | "hybrid"
      | "onsite"
      | null,
    experienceMin: experience?.minimum ?? null,
    experienceMax: experience?.maximum ?? null,
    location,
    salaryMin: salary?.minimum ?? null,
    salaryMax: salary?.maximum ?? null,
    currency: salary?.currency ?? null,
    skills: allSkills.slice(0, 50),
    education: extractEducation(text, lines),
    responsibilities,
    requirements,
    description,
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
    benefits: cleanJdTextBlock(
      findSection(lines, SECTION_LABELS.benefits, MAX_SECTION_CHARS),
      MAX_SECTION_CHARS
    ),
  };
};
