import { strFromU8, unzipSync } from "fflate";
import type {
  ApiClient,
  BackendEngagementType,
  BackendWorkMode,
} from "@/types/api";

export type AutoFillJobFields = {
  jobTitle?: string;
  client?: string;
  location?: string;
  workMode?: BackendWorkMode;
  engagementType?: BackendEngagementType;
  minExperience?: string;
  maxExperience?: string;
  mandatorySkills?: string;
  preferredSkills?: string;
  publicJD?: string;
  responsibilities?: string;
  education?: string;
  workTimings?: string;
  timeZone?: string;
  eligibility?: string;
  positions?: string;
  deadline?: string;
  budget?: string;
};

export type AutoFillResult = {
  fields: AutoFillJobFields;
  filledFieldLabels: string[];
};

const SKILL_ALIASES: Record<string, string[]> = {
  javascript: ["javascript", "js", "ecmascript", "es6"],
  typescript: ["typescript", "ts"],
  "node.js": ["node.js", "nodejs", "node"],
  "react.js": ["react", "react.js", "reactjs"],
  "next.js": ["next.js", "nextjs"],
  "vue.js": ["vue", "vue.js", "vuejs"],
  angular: ["angular", "angularjs"],
  "express.js": ["express", "express.js", "expressjs"],
  "c#": ["c#", "c sharp", "csharp"],
  "c++": ["c++", "cpp"],
  ".net": [".net", "dotnet", "asp.net", "aspnet"],
  postgresql: ["postgresql", "postgres"],
  mongodb: ["mongodb", "mongo"],
  mysql: ["mysql"],
  "microsoft sql server": ["microsoft sql server", "sql server", "mssql"],
  "amazon web services": ["amazon web services", "aws"],
  "google cloud platform": ["google cloud platform", "gcp"],
  "microsoft azure": ["microsoft azure", "azure"],
  "machine learning": ["machine learning", "ml"],
  "artificial intelligence": ["artificial intelligence", "ai"],
  "scikit-learn": ["scikit-learn", "sklearn"],
  "ci/cd": ["ci/cd", "continuous integration", "continuous delivery"],
  "rest api": ["rest api", "restful api", "restful apis", "rest apis"],
  graphql: ["graphql", "graph ql"],
  "spring boot": ["spring boot"],
  "spring framework": ["spring framework", "spring"],
  "ruby on rails": ["ruby on rails", "rails"],
  "objective-c": ["objective-c", "objective c"],
  "tailwind css": ["tailwind css", "tailwindcss", "tailwind"],
};

const SKILL_CATALOG = [
  "Java",
  "Python",
  "JavaScript",
  "TypeScript",
  "C",
  "C++",
  "C#",
  ".NET",
  "PHP",
  "Ruby",
  "Go",
  "Golang",
  "Rust",
  "Kotlin",
  "Swift",
  "Scala",
  "Node.js",
  "React.js",
  "Next.js",
  "Vue.js",
  "Angular",
  "Svelte",
  "Redux",
  "Express.js",
  "NestJS",
  "Django",
  "Flask",
  "FastAPI",
  "Spring Boot",
  "Spring Framework",
  "ASP.NET",
  "Ruby on Rails",
  "HTML",
  "CSS",
  "Tailwind CSS",
  "Bootstrap",
  "SQL",
  "PostgreSQL",
  "MySQL",
  "Microsoft SQL Server",
  "SQLite",
  "MongoDB",
  "Redis",
  "Elasticsearch",
  "DynamoDB",
  "Firebase",
  "Prisma",
  "Mongoose",
  "REST API",
  "GraphQL",
  "gRPC",
  "Microservices",
  "Docker",
  "Kubernetes",
  "Jenkins",
  "GitHub Actions",
  "GitLab CI",
  "CI/CD",
  "Terraform",
  "Ansible",
  "Amazon Web Services",
  "Microsoft Azure",
  "Google Cloud Platform",
  "Linux",
  "Git",
  "Machine Learning",
  "Artificial Intelligence",
  "TensorFlow",
  "PyTorch",
  "scikit-learn",
  "Pandas",
  "NumPy",
  "Apache Spark",
  "Kafka",
  "RabbitMQ",
  "Jest",
  "Cypress",
  "Playwright",
  "Selenium",
  "Agile",
  "Scrum",
  "Jira",
  "Tableau",
  "Power BI",
  "Excel",
  "Salesforce",
  "SAP",
  "Figma",
  "Objective-C",
  "React Native",
  "Flutter",
  "Android",
  "iOS",
];

type SectionKey =
  | "summary"
  | "responsibilities"
  | "mandatory"
  | "preferred"
  | "education"
  | "eligibility";

const SECTION_HEADINGS: Array<{ key: SectionKey; patterns: RegExp[] }> = [
  {
    key: "summary",
    patterns: [
      /^(?:public\s+job\s+description|public\s+jd|about\s+the\s+role|about\s+the\s+job|job\s+description|role\s+summary|job\s+summary|position\s+summary|overview|role\s+overview|summary|the\s+role)$/i,
    ],
  },
  {
    key: "responsibilities",
    patterns: [
      /^(?:key\s+responsibilities|primary\s+responsibilities|roles?\s*(?:&|and)\s*responsibilities|responsibilities|what\s+you\s*(?:will|'ll)\s*do|duties|job\s+duties|day[- ]to[- ]day(?:\s+responsibilities)?|key\s+deliverables|your\s+impact)$/i,
    ],
  },
  {
    key: "mandatory",
    patterns: [
      /^(?:mandatory\s+skills|required\s+skills|must[- ]have(?:\s+skills)?|core\s+skills|technical\s+skills|key\s+skills|skills\s+required|skill\s*sets?\s*(?:required)?|skills\s*sets?\s*(?:required)?|tech(?:nology)?\s+stack|skills|requirements|required\s+qualifications|qualifications|basic\s+qualifications|what\s+we(?:'re|\s+are)\s+looking\s+for)$/i,
    ],
  },
  {
    key: "preferred",
    patterns: [
      /^(?:preferred\s+skills|preferred\s+qualifications|nice\s+to\s+have(?:\s+skills)?|good\s+to\s+have(?:\s+skills)?|bonus(?:\s+skills)?|desired\s+skills|optional\s+skills|additional\s+skills|preferred)$/i,
    ],
  },
  {
    key: "education",
    patterns: [
      /^(?:education|educational\s+qualifications?|academic\s+qualifications?|education\s*(?:&|and)\s*certifications?)$/i,
    ],
  },
  {
    key: "eligibility",
    patterns: [
      /^(?:eligibility|eligibility\s+criteria|work\s+authorization|additional\s+eligibility)$/i,
    ],
  },
];

const METADATA_LABEL_PATTERN =
  /^(job\s*title|title|role|job\s*role|position|designation|client|company|organization|hiring\s+company|location|job\s*location|work\s*location|city|based\s+in|work\s*mode|work\s*arrangement|workplace\s*type|engagement\s*type|employment\s*type|job\s*type|exp|total\s*exp|relevant\s*exp|experience|required\s*experience|experience\s*required|years\s+of\s+experience|min(?:imum)?\s*experience(?:\s*\(years?\))?|max(?:imum)?\s*experience(?:\s*\(years?\))?|mandatory\s*skills|required\s*skills|must[- ]have\s*skills|core\s*skills|technical\s*skills|key\s*skills|preferred\s*skills|nice\s*to\s*have|good\s*to\s*have|desired\s*skills|business\s*domain|domain|industry|education|educational\s*qualification|qualification|degree|work\s*timings?|working\s*hours|shift(?:\s*timings?)?|timings|time\s*zone|timezone|tz|eligibility(?:\s*criteria)?|work\s*authorization|visa|positions|number\s+of\s+positions|no\.?\s*of\s+positions|openings|vacancies|headcount|deadline|application\s*deadline|apply\s*by|last\s*date(?:\s+to\s+apply)?|closing\s*date|budget|salary(?:\s*range)?|ctc|compensation|package|pay(?:\s*range)?|rate|hourly\s*rate)$/i;

const GENERIC_HEADER_LINES = new Set([
  "job description",
  "jd",
  "about us",
  "company overview",
  "role overview",
  "position overview",
  "careers",
  "job posting",
]);

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
}

function normalizeSkillToken(value: string): string {
  return value.toLowerCase().replace(/[^a-z0-9+#.]+/g, " ").trim();
}

const ALIAS_ENTRIES = Object.entries(SKILL_ALIASES).map(
  ([canonical, aliases]) => ({
    canonical,
    aliases: aliases.map(normalizeSkillToken),
  }),
);

function canonicalizeSkill(skill: string): string {
  const normalized = normalizeSkillToken(skill);
  return (
    ALIAS_ENTRIES.find((entry) => entry.aliases.includes(normalized))
      ?.canonical ?? normalized
  );
}

function extractCatalogSkills(text: string): string[] {
  const normalizedText = normalizeSkillToken(text);
  const matched = SKILL_CATALOG.filter((skill) => {
    const aliases =
      ALIAS_ENTRIES.find((entry) => entry.canonical === canonicalizeSkill(skill))
        ?.aliases ?? [normalizeSkillToken(skill)];

    return aliases.some((alias) =>
      new RegExp(
        `(^|[^a-z0-9+#])${escapeRegex(alias)}($|[^a-z0-9+#])`,
        "i",
      ).test(normalizedText),
    );
  });

  return deduplicateSkills(matched);
}

function deduplicateSkills(skills: string[]): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of skills) {
    const cleaned = raw.replace(/^[\s•*\-–—]+|[\s.;:]+$/g, "").trim();
    if (!cleaned || cleaned.length > 48) continue;
    const key = canonicalizeSkill(cleaned);
    if (!key || seen.has(key)) continue;
    seen.add(key);
    result.push(cleaned);
  }
  return result;
}

function stripInlineMarkdown(line: string): string {
  return line
    .replace(/\*+([^*\n]+?)\*+/g, "$1")
    .replace(/__([^_\n]+?)__/g, "$1")
    .replace(/(^|\s)_([^_\n]+?)_(?=\s|$)/g, "$1$2");
}

function parseExplicitSkillList(raw: string): string[] {
  const prosePrefix =
    /^(?:strong|experience|proficien\w+|knowledge|understanding|familiarity|ability|good|excellent|solid|hands[- ]on|working|deep|proven|minimum|at\s+least)\b/i;
  const nonSkillCategoryPrefix =
    /^(?:business\s*domain|domain|industry|location|exp(?:erience)?|education|eligibility|salary|budget|ctc|deadline)\b/i;

  const splitShortSlashPair = (token: string): string[] => {
    const slashParts = token.split(/\s+\/\s+/);
    if (
      slashParts.length >= 2 &&
      slashParts.every(
        (part) => part.trim().length <= 20 && part.trim().split(/\s+/).length <= 2,
      )
    ) {
      return slashParts;
    }
    return [token];
  };

  const candidates = raw
    .split(/\n/)
    .flatMap((line) => {
      let cleanedLine = stripInlineMarkdown(line)
        .replace(/^[\s•*\-–—]+/, "")
        .trim();
      if (!cleanedLine || prosePrefix.test(cleanedLine)) return [];

      const categoryMatch = /^([A-Za-z0-9 &/.-]{2,40}):\s*(.+)$/.exec(
        cleanedLine,
      );
      if (categoryMatch) {
        if (nonSkillCategoryPrefix.test(categoryMatch[1].trim())) {
          return [];
        }
        cleanedLine = categoryMatch[2].trim();
      }

      return cleanedLine
        .split(/[,;|]+/)
        .flatMap((part) => splitShortSlashPair(part));
    })
    .map((part) =>
      part
        .replace(/^[\s•*\-–—]+/, "")
        .replace(/^(?:and|or)\s+/i, "")
        .replace(/\s*\([^)]*\)\s*/g, " ")
        .replace(/\s*\([^)]*$/g, "")
        .replace(/^[^()]*\)\s*/g, "")
        .trim(),
    )
    .filter((part) => part.length >= 2 && part.length <= 45)
    .filter((part) => part.split(/\s+/).length <= 4)
    .filter(
      (part) =>
        !/\b(years?|yrs?|experience|degree|bachelor|master|skills?|required|preferred|domain)\b/i.test(
          part,
        ),
    );
  return deduplicateSkills(candidates);
}

function cleanHeadingText(line: string): string {
  return stripInlineMarkdown(line)
    .replace(/^#{1,6}\s*/, "")
    .replace(/:+$/, "")
    .trim();
}

function detectSectionHeading(line: string): SectionKey | null {
  const cleaned = cleanHeadingText(line);
  if (!cleaned || cleaned.length > 55) return null;
  for (const entry of SECTION_HEADINGS) {
    if (entry.patterns.some((pattern) => pattern.test(cleaned))) {
      return entry.key;
    }
  }
  return null;
}

function extractLabeledFields(lines: string[]): Record<string, string> {
  const fields: Record<string, string> = {};

  const processSegment = (segment: string) => {
    const match = /^([A-Za-z0-9 .&/'-]+?)\s*:\s*(.+)$/.exec(segment.trim());
    if (!match) return;
    const rawLabel = match[1].trim();
    const value = match[2].trim();
    if (!value || !METADATA_LABEL_PATTERN.test(rawLabel)) return;
    const normalizedLabel = rawLabel.toLowerCase().replace(/\s+/g, " ");
    if (!fields[normalizedLabel]) {
      fields[normalizedLabel] = value;
    }
  };

  for (const line of lines) {
    if (line.includes("|") && line.includes(":")) {
      for (const segment of line.split("|")) {
        processSegment(segment);
      }
    } else {
      processSegment(line);
    }
  }

  return fields;
}

function firstLabelValue(
  labeled: Record<string, string>,
  keys: string[],
): string | undefined {
  for (const key of keys) {
    const value = labeled[key];
    if (value) return value;
  }
  return undefined;
}

function splitSections(lines: string[]): {
  introLines: string[];
  sections: Record<SectionKey, string[]>;
} {
  const introLines: string[] = [];
  const sections: Record<SectionKey, string[]> = {
    summary: [],
    responsibilities: [],
    mandatory: [],
    preferred: [],
    education: [],
    eligibility: [],
  };

  let activeSection: SectionKey | null = null;

  for (const line of lines) {
    const trimmed = line.trim();
    if (!trimmed) {
      if (activeSection) {
        sections[activeSection].push("");
      } else if (introLines.length > 0) {
        introLines.push("");
      }
      continue;
    }

    // Check inline "Section: value" when the label is also a section heading
    const inlineSectionMatch = /^([A-Za-z0-9 '&/-]+?)\s*:\s*(.+)$/.exec(trimmed);
    if (inlineSectionMatch) {
      const headingKey = detectSectionHeading(inlineSectionMatch[1]);
      if (headingKey) {
        activeSection = headingKey;
        sections[headingKey].push(inlineSectionMatch[2].trim());
        continue;
      }
    }

    const headingKey = detectSectionHeading(trimmed);
    if (headingKey) {
      activeSection = headingKey;
      continue;
    }

    if (
      activeSection &&
      activeSection !== "mandatory" &&
      activeSection !== "preferred" &&
      isMetadataLine(trimmed)
    ) {
      activeSection = null;
      continue;
    }

    if (activeSection) {
      sections[activeSection].push(trimmed);
    } else {
      introLines.push(trimmed);
    }
  }

  return { introLines, sections };
}

function isMetadataLine(line: string): boolean {
  const trimmed = line.trim();
  if (!trimmed) return false;
  if (trimmed.includes("|") && trimmed.includes(":")) {
    return trimmed
      .split("|")
      .some((segment) => {
        const match = /^([A-Za-z0-9 .&/'-]+?)\s*:/.exec(segment.trim());
        return Boolean(match && METADATA_LABEL_PATTERN.test(match[1].trim()));
      });
  }
  const match = /^([A-Za-z0-9 .&/'-]+?)\s*:/.exec(trimmed);
  return Boolean(match && METADATA_LABEL_PATTERN.test(match[1].trim()));
}

function detectWorkMode(text: string): BackendWorkMode | undefined {
  if (/\bhybrid\b/i.test(text)) return "hybrid";
  if (
    /\b(on[- ]?site|in[- ]?office|work\s+from\s+office|wfo)\b/i.test(text)
  ) {
    return "onsite";
  }
  if (/\b(remote|work\s+from\s+home|wfh)\b/i.test(text)) {
    return "remote";
  }
  return undefined;
}

function detectEngagementType(text: string): BackendEngagementType | undefined {
  if (
    /\b(contract[- ]?to[- ]?hire|c2h|temp[- ]?to[- ]?perm)\b/i.test(text)
  ) {
    return "contract_to_hire";
  }
  if (/\b(contract|contractor|freelance|consultant|c2c|1099)\b/i.test(text)) {
    return "contract";
  }
  if (
    /\b(permanent|full[- ]?time|fte|regular\s+employment)\b/i.test(text)
  ) {
    return "permanent";
  }
  if (/\b(part[- ]?time|intern(?:ship)?|temporary|other)\b/i.test(text)) {
    return "other";
  }
  return undefined;
}

function extractExperienceRange(
  labeled: Record<string, string>,
  fullText: string,
): { min?: string; max?: string } {
  const minLabeled = firstLabelValue(labeled, [
    "min experience",
    "minimum experience",
    "min experience (years)",
    "minimum experience (years)",
    "min experience (year)",
    "minimum experience (year)",
  ]);
  const maxLabeled = firstLabelValue(labeled, [
    "max experience",
    "maximum experience",
    "max experience (years)",
    "maximum experience (years)",
    "max experience (year)",
    "maximum experience (year)",
  ]);
  if (minLabeled || maxLabeled) {
    const minMatch = minLabeled?.match(/\d{1,2}/);
    const maxMatch = maxLabeled?.match(/\d{1,2}/);
    const minNum = minMatch ? Number(minMatch[0]) : undefined;
    const maxNum = maxMatch ? Number(maxMatch[0]) : minNum;
    if (minNum !== undefined) {
      return {
        min: String(minNum),
        max: String(Math.max(minNum, maxNum ?? minNum)),
      };
    }
  }

  const expSource =
    firstLabelValue(labeled, [
      "exp",
      "total exp",
      "relevant exp",
      "experience",
      "required experience",
      "experience required",
      "years of experience",
    ]) ?? fullText;

  const rangeMatch =
    /(\d{1,2})\s*(?:-|to|–|—)\s*(\d{1,2})\s*\+?\s*(?:years?|yrs?)\b/i.exec(
      expSource,
    );
  if (rangeMatch) {
    const min = Number(rangeMatch[1]);
    const max = Math.max(min, Number(rangeMatch[2]));
    return { min: String(min), max: String(max) };
  }

  const plusMatch =
    /(?:minimum|min\.?|at\s+least)?\s*(\d{1,2})\s*\+\s*(?:years?|yrs?)\b/i.exec(
      expSource,
    ) ??
    /(?:minimum|min\.?|at\s+least)?\s*(\d{1,2})\s*(?:years?|yrs?)\s*\+/i.exec(
      expSource,
    ) ??
    /(?:minimum|min\.?|at\s+least)\s*(\d{1,2})\s*(?:years?|yrs?)\b/i.exec(
      expSource,
    );
  if (plusMatch) {
    const min = Number(plusMatch[1]);
    return { min: String(min), max: String(min) };
  }

  const singleMatch =
    /(\d{1,2})\s*(?:years?|yrs?)(?:\s+of\s+(?:relevant\s+)?experience)?\b/i.exec(
      expSource,
    );
  if (singleMatch) {
    const min = Number(singleMatch[1]);
    return { min: String(min), max: String(min) };
  }

  if (/\bfresher\b|\bentry[- ]level\b/i.test(expSource)) {
    return { min: "0", max: "1" };
  }

  return {};
}

function parseDateToInputValue(raw: string): string | undefined {
  const trimmed = raw.trim();
  const isoMatch = /\b(\d{4})-(\d{2})-(\d{2})\b/.exec(trimmed);
  if (isoMatch) {
    const candidate = `${isoMatch[1]}-${isoMatch[2]}-${isoMatch[3]}`;
    const parsed = new Date(`${candidate}T00:00:00Z`);
    if (!Number.isNaN(parsed.getTime())) return candidate;
  }

  const slashMatch = /\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/.exec(trimmed);
  if (slashMatch) {
    const first = Number(slashMatch[1]);
    const second = Number(slashMatch[2]);
    const year = Number(slashMatch[3]);
    let day = first;
    let month = second;
    if (second > 12 && first <= 12) {
      month = first;
      day = second;
    }
    if (month >= 1 && month <= 12 && day >= 1 && day <= 31) {
      const mm = String(month).padStart(2, "0");
      const dd = String(day).padStart(2, "0");
      const iso = `${year}-${mm}-${dd}`;
      const parsed = new Date(`${iso}T00:00:00Z`);
      if (
        !Number.isNaN(parsed.getTime()) &&
        parsed.getUTCMonth() + 1 === month &&
        parsed.getUTCDate() === day
      ) {
        return iso;
      }
    }
  }

  const monthNames = [
    "jan",
    "feb",
    "mar",
    "apr",
    "may",
    "jun",
    "jul",
    "aug",
    "sep",
    "oct",
    "nov",
    "dec",
  ];
  const namedMatch =
    /\b(\d{1,2})\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)[,\s]+(\d{4})\b/i.exec(
      trimmed,
    ) ??
    /\b(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})[,\s]+(\d{4})\b/i.exec(
      trimmed,
    );

  if (namedMatch) {
    const isDayFirst = /^\d/.test(namedMatch[1]);
    const day = Number(isDayFirst ? namedMatch[1] : namedMatch[2]);
    const monthStr = (isDayFirst ? namedMatch[2] : namedMatch[1])
      .slice(0, 3)
      .toLowerCase();
    const year = Number(namedMatch[3]);
    const month = monthNames.indexOf(monthStr) + 1;
    if (month >= 1 && day >= 1 && day <= 31) {
      const iso = `${year}-${String(month).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
      const parsed = new Date(`${iso}T00:00:00Z`);
      if (
        !Number.isNaN(parsed.getTime()) &&
        parsed.getUTCMonth() + 1 === month &&
        parsed.getUTCDate() === day
      ) {
        return iso;
      }
    }
  }

  return undefined;
}

const TITLE_PREFIX_RE =
  /^(?:(?:we\s+are\s+|we're\s+)?(?:looking\s+for(?:\s+(?:a|an|the|role\s+of))?|hiring(?:\s+for)?(?:\s+a|an)?|urgent(?:ly)?\s+(?:requirement|opening|hiring)(?:\s+for)?|requirement\s+for(?:\s+a|an)?|opening(?:s)?\s+for(?:\s+a|an)?|need(?:ed|ing)?\s+(?:a|an)?|vacancy\s+for(?:\s+a|an)?|vacancies\s+for(?:\s+a|an)?|position\s+for(?:\s+a|an)?|search(?:ing)?\s+for(?:\s+a|an)?|as\s+(?:a|an)\s+|(?:\w{2,6}\s+)?(?:as\s+a|as\s+an|for\s+a|for\s+an)|(?:job\s+)?title\s*[:：]\s*[:：]?)\s*)/i;

function cleanTitle(rawTitle: string): string {
  let stripped = stripInlineMarkdown(rawTitle)
    .replace(/^#{1,6}\s*/, "")
    .replace(
      /\s*\((?:remote|hybrid|on[- ]?site|full[- ]?time|contract|permanent)\)\s*$/i,
      "",
    )
    .replace(/[.;,]+$/, "")
    .trim();
  
  // Strip common prefixes
  const prefixMatch = TITLE_PREFIX_RE.exec(stripped);
  if (prefixMatch) {
    stripped = stripped.slice(prefixMatch[0].length).trim();
  }
  
  // Extract only the title part before first comma or long clause
  const commaIndex = stripped.indexOf(',');
  if (commaIndex > 0 && commaIndex < 100) {
    stripped = stripped.slice(0, commaIndex).trim();
  }
  
  // Stop at common separators that indicate description starts
  const separators = [' - you ', ' – you ', ' — you ', '. You ', ', you '];
  for (const sep of separators) {
    const sepIndex = stripped.toLowerCase().indexOf(sep.toLowerCase());
    if (sepIndex > 10) {
      stripped = stripped.slice(0, sepIndex).trim();
      break;
    }
  }
  
  // Remove trailing punctuation
  stripped = stripped.replace(/[,;:–—-]+$/, '').trim();
  
  // Enforce maximum length of 100 characters
  if (stripped.length > 100) {
    stripped = stripped.slice(0, 100).trim();
  }
  
  return stripped;
}

function extractJobTitle(
  labeled: Record<string, string>,
  lines: string[],
): string | undefined {
  const explicit = firstLabelValue(labeled, [
    "job title",
    "title",
    "role",
    "job role",
    "position",
    "designation",
  ]);
  if (explicit) return cleanTitle(explicit);

  for (const line of lines.slice(0, 8)) {
    const trimmed = stripInlineMarkdown(line).trim();
    if (!trimmed) continue;
    if (isMetadataLine(trimmed) || detectSectionHeading(trimmed)) continue;
    if (/^\d{1,2}\s*(?:-|to|–|—|\+)?\s*(?:years?|yrs?)\+?$/i.test(trimmed)) {
      continue;
    }
    const normalized = cleanHeadingText(trimmed).toLowerCase();
    if (GENERIC_HEADER_LINES.has(normalized)) continue;
    
    // Stricter length and word count checks for job titles
    const wordCount = trimmed.split(/\s+/).length;
    if (trimmed.length >= 3 && trimmed.length <= 120 && wordCount <= 12 && !/[.!?]$/.test(trimmed)) {
      return cleanTitle(trimmed);
    }
    break;
  }

  return undefined;
}

function matchClientId(
  labeled: Record<string, string>,
  lines: string[],
  clients: ApiClient[],
): string | undefined {
  if (clients.length === 0) return undefined;
  const candidateName = firstLabelValue(labeled, [
    "client",
    "company",
    "organization",
    "hiring company",
  ]);

  if (candidateName) {
    const lowerTarget = candidateName.toLowerCase();
    const matched =
      clients.find((c) => c.companyName.toLowerCase() === lowerTarget) ??
      clients.find(
        (c) =>
          lowerTarget.includes(c.companyName.toLowerCase()) ||
          c.companyName.toLowerCase().includes(lowerTarget),
      );
    if (matched) return matched._id;
  }

  const headerText = lines.slice(0, 8).join("\n").toLowerCase();
  const headerMatch = clients.find((c) =>
    headerText.includes(c.companyName.toLowerCase()),
  );
  return headerMatch?._id;
}

function extractLocation(
  labeled: Record<string, string>,
  lines: string[],
): string | undefined {
  const explicit = firstLabelValue(labeled, [
    "location",
    "job location",
    "work location",
    "city",
    "based in",
  ]);
  if (explicit) {
    return explicit
      .replace(/\s*\((?:remote|hybrid|on[- ]?site)\)\s*$/i, "")
      .trim();
  }

  for (const line of lines.slice(0, 6)) {
    if (line.includes("·")) {
      const firstSegment = line.split("·")[0]?.trim();
      if (
        firstSegment &&
        firstSegment.length >= 2 &&
        firstSegment.length <= 70 &&
        !/\b(remote|hybrid|on[- ]?site|full[- ]?time|contract)\b/i.test(
          firstSegment,
        )
      ) {
        return firstSegment;
      }
    }
  }

  const commonLocationMatch =
    /\b(?:location|based in)\s*[:\-]\s*([^\n|•]{2,70})/i.exec(
      lines.slice(0, 12).join("\n"),
    );
  if (commonLocationMatch) {
    return commonLocationMatch[1].trim();
  }

  return undefined;
}

function extractEducation(
  labeled: Record<string, string>,
  sections: Record<SectionKey, string[]>,
  lines: string[],
): string | undefined {
  const explicit = firstLabelValue(labeled, [
    "education",
    "educational qualification",
    "qualification",
    "degree",
  ]);
  if (explicit) return explicit;

  const sectionText = sections.education
    .map((line) => line.replace(/^[\s•*\-–—]+/, "").trim())
    .filter(Boolean)
    .join("; ");
  if (sectionText) return sectionText;

  const degreeLine = lines.find((line) =>
    /\b(bachelor'?s?|master'?s?|b\.?tech|b\.?e\.?|m\.?tech|m\.?e\.?|bca|mca|mba|b\.?sc|m\.?sc|ph\.?d|degree\s+in|diploma\s+in)\b/i.test(
      line,
    ),
  );
  return degreeLine
    ? degreeLine.replace(/^[\s•*\-–—]+/, "").trim()
    : undefined;
}

function extractEligibility(
  labeled: Record<string, string>,
  sections: Record<SectionKey, string[]>,
  lines: string[],
): string | undefined {
  const explicit = firstLabelValue(labeled, [
    "eligibility",
    "eligibility criteria",
    "work authorization",
    "visa",
  ]);
  if (explicit) return explicit;

  const domain = firstLabelValue(labeled, [
    "business domain",
    "domain",
    "industry",
  ]);
  if (domain) {
    const hasOpenParen = domain.includes("(") && !domain.includes(")");
    const cleanedDomain = domain.replace(/[.;,]+$/, "").trim();
    return `Business domain: ${hasOpenParen ? `${cleanedDomain})` : cleanedDomain}`;
  }

  const sectionText = sections.eligibility
    .map((line) => line.replace(/^[\s•*\-–—]+/, "").trim())
    .filter(Boolean)
    .join("\n");
  if (sectionText) return sectionText;

  const eligibilityLines = lines
    .filter((line) =>
      /\b(work\s+authorization|work\s+permit|visa\s+sponsorship|citizenship|security\s+clearance|notice\s+period|immediate\s+joiner|relocat|background\s+check)\b/i.test(
        line,
      ),
    )
    .map((line) => line.replace(/^[\s•*\-–—]+/, "").trim());

  if (eligibilityLines.length > 0) {
    return [...new Set(eligibilityLines)].slice(0, 3).join("; ");
  }

  return undefined;
}

function extractWorkTimings(
  labeled: Record<string, string>,
  fullText: string,
): string | undefined {
  const explicit = firstLabelValue(labeled, [
    "work timings",
    "work timing",
    "working hours",
    "shift",
    "shift timings",
    "timings",
  ]);
  if (explicit) return explicit;

  const timeRangeMatch =
    /\b(\d{1,2}(?::\d{2})?\s*(?:AM|PM)\s*(?:-|to|–|—)\s*\d{1,2}(?::\d{2})?\s*(?:AM|PM)(?:\s+[A-Z]{2,5})?)\b/i.exec(
      fullText,
    );
  if (timeRangeMatch) return timeRangeMatch[1].trim();

  const shiftMatch =
    /\b((?:US|UK|APAC|EMEA|Day|Night|General|Rotational|Flexible)\s+Shift)\b/i.exec(
      fullText,
    );
  return shiftMatch ? shiftMatch[1].trim() : undefined;
}

function extractTimeZone(
  labeled: Record<string, string>,
  fullText: string,
): string | undefined {
  const explicit = firstLabelValue(labeled, ["time zone", "timezone", "tz"]);
  if (explicit) return explicit;

  const ianaMatch = /\b((?:Asia|America|Europe|Australia|Pacific)\/[A-Za-z_]+)\b/.exec(
    fullText,
  );
  if (ianaMatch) return ianaMatch[1];

  const tzAbbrMatch = /\b(IST|EST|EDT|PST|PDT|CST|CDT|MST|UTC|GMT|CET|SGT|AEST)\b/.exec(
    fullText,
  );
  return tzAbbrMatch ? tzAbbrMatch[1] : undefined;
}

function extractPositions(
  labeled: Record<string, string>,
  fullText: string,
): string | undefined {
  const explicit = firstLabelValue(labeled, [
    "positions",
    "number of positions",
    "no. of positions",
    "no of positions",
    "openings",
    "vacancies",
    "headcount",
  ]);
  if (explicit) {
    const num = /\d+/.exec(explicit);
    if (num && Number(num[0]) >= 1) return num[0];
  }

  const inlineMatch =
    /\b(\d+)\s+(?:openings?|positions?|vacancies)\b/i.exec(fullText);
  if (inlineMatch && Number(inlineMatch[1]) >= 1) return inlineMatch[1];

  return undefined;
}

function extractBudget(
  labeled: Record<string, string>,
  fullText: string,
): string | undefined {
  const explicit = firstLabelValue(labeled, [
    "budget",
    "salary",
    "salary range",
    "ctc",
    "compensation",
    "package",
    "pay",
    "pay range",
    "rate",
    "hourly rate",
  ]);
  if (explicit) return explicit;

  const compMatch =
    /((?:₹|INR|USD|\$|EUR|€|GBP|£)\s*\d[\d,.]*(?:\s*[kKlL])?(?:\s*(?:-|to|–|—)\s*(?:₹|INR|USD|\$|EUR|€|GBP|£)?\s*\d[\d,.]*(?:\s*[kKlL])?)?(?:\s*(?:LPA|per\s+annum|p\.?a\.?|\/\s*(?:hr|hour|month|year)))?|\b\d{1,3}(?:\.\d+)?\s*(?:-|to|–|—)\s*\d{1,3}(?:\.\d+)?\s*LPA\b)/i.exec(
      fullText,
    );
  return compMatch ? compMatch[1].trim() : undefined;
}

export function parseJobDescriptionText(
  rawText: string,
  clients: ApiClient[] = [],
): AutoFillResult {
  const normalized = rawText.replace(/\r\n?/g, "\n").trim();
  if (!normalized) {
    return { fields: {}, filledFieldLabels: [] };
  }

  const lines = normalized
    .split("\n")
    .map((line) => stripInlineMarkdown(line).trimEnd());
  const labeled = extractLabeledFields(lines);
  const { introLines, sections } = splitSections(lines);

  const fields: AutoFillJobFields = {};
  const filledFieldLabels: string[] = [];

  const recordField = <Key extends keyof AutoFillJobFields>(
    key: Key,
    value: AutoFillJobFields[Key],
    label: string,
  ) => {
    if (value !== undefined && String(value).trim() !== "") {
      fields[key] = value;
      filledFieldLabels.push(label);
    }
  };

  recordField("jobTitle", extractJobTitle(labeled, lines), "Job title");
  recordField("client", matchClientId(labeled, lines, clients), "Client");
  recordField("location", extractLocation(labeled, lines), "Location");

  const workModeSource =
    firstLabelValue(labeled, [
      "work mode",
      "work arrangement",
      "workplace type",
    ]) ?? normalized;
  recordField("workMode", detectWorkMode(workModeSource), "Work mode");

  const engagementSource =
    firstLabelValue(labeled, [
      "engagement type",
      "employment type",
      "job type",
    ]) ?? normalized;
  recordField(
    "engagementType",
    detectEngagementType(engagementSource),
    "Engagement type",
  );

  // Public JD summary
  const summaryBody = sections.summary.join("\n").trim();
  const introProse = introLines
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return true;
      if (isMetadataLine(trimmed)) return false;
      if (
        trimmed.includes("·") &&
        /\b(remote|hybrid|on[- ]?site|full[- ]?time|permanent|contract)\b/i.test(
          trimmed,
        )
      ) {
        return false;
      }
      const headingText = cleanHeadingText(trimmed).toLowerCase();
      if (GENERIC_HEADER_LINES.has(headingText)) return false;
      if (fields.jobTitle && cleanTitle(trimmed) === fields.jobTitle) {
        return false;
      }
      return true;
    })
    .join("\n")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  const cleanedBodyFallback = lines
    .filter((line) => {
      const trimmed = line.trim();
      if (!trimmed) return false;
      if (/^(?:exp|experience|budget|salary|ctc|deadline)\s*:/i.test(trimmed)) {
        return false;
      }
      return true;
    })
    .join("\n")
    .trim();

  const publicJD = summaryBody || introProse || cleanedBodyFallback || normalized;
  recordField("publicJD", publicJD, "Public job description");

  // Responsibilities
  const responsibilities = sections.responsibilities
    .map((line) => line.replace(/^[\s•*\-–—]+/, "").trim())
    .filter(Boolean)
    .map((line) => `- ${line}`)
    .join("\n");
  recordField("responsibilities", responsibilities || undefined, "Responsibilities");

  recordField("workTimings", extractWorkTimings(labeled, normalized), "Work timings");
  recordField("timeZone", extractTimeZone(labeled, normalized), "Time zone");

  // Experience
  const experience = extractExperienceRange(labeled, normalized);
  if (experience.min !== undefined) {
    recordField("minExperience", experience.min, "Minimum experience");
  }
  if (experience.max !== undefined) {
    recordField("maxExperience", experience.max, "Maximum experience");
  }

  // Skills
  const explicitMandatoryRaw = firstLabelValue(labeled, [
    "mandatory skills",
    "required skills",
    "must-have skills",
    "must have skills",
    "core skills",
    "technical skills",
    "key skills",
  ]);
  const explicitPreferredRaw = firstLabelValue(labeled, [
    "preferred skills",
    "nice to have",
    "good to have",
    "desired skills",
  ]);

  const mandatorySectionText = sections.mandatory.join("\n");
  const preferredSectionText = sections.preferred.join("\n");

  const explicitMandatorySkills = [
    ...(mandatorySectionText ? parseExplicitSkillList(mandatorySectionText) : []),
    ...(explicitMandatoryRaw ? parseExplicitSkillList(explicitMandatoryRaw) : []),
  ];

  const mandatoryList = deduplicateSkills(
    explicitMandatorySkills.length >= 2
      ? explicitMandatorySkills
      : [
          ...explicitMandatorySkills,
          ...(mandatorySectionText
            ? extractCatalogSkills(mandatorySectionText)
            : []),
        ],
  );

  const fallbackMandatory =
    mandatoryList.length > 0
      ? mandatoryList
      : extractCatalogSkills(normalized);

  const mandatoryKeys = new Set(fallbackMandatory.map(canonicalizeSkill));

  const explicitPreferredSkills = [
    ...(preferredSectionText ? parseExplicitSkillList(preferredSectionText) : []),
    ...(explicitPreferredRaw ? parseExplicitSkillList(explicitPreferredRaw) : []),
  ];

  const preferredList = deduplicateSkills(
    explicitPreferredSkills.length >= 2
      ? explicitPreferredSkills
      : [
          ...explicitPreferredSkills,
          ...(preferredSectionText
            ? extractCatalogSkills(preferredSectionText)
            : []),
        ],
  ).filter((skill) => !mandatoryKeys.has(canonicalizeSkill(skill)));

  if (fallbackMandatory.length > 0) {
    recordField(
      "mandatorySkills",
      fallbackMandatory.join(", "),
      "Mandatory skills",
    );
  }
  if (preferredList.length > 0) {
    recordField(
      "preferredSkills",
      preferredList.join(", "),
      "Preferred skills",
    );
  }

  recordField(
    "education",
    extractEducation(labeled, sections, lines),
    "Education",
  );
  recordField(
    "eligibility",
    extractEligibility(labeled, sections, lines),
    "Eligibility",
  );
  recordField("positions", extractPositions(labeled, normalized), "Positions");

  const deadlineRaw = firstLabelValue(labeled, [
    "deadline",
    "application deadline",
    "apply by",
    "last date",
    "last date to apply",
    "closing date",
  ]);
  if (deadlineRaw) {
    recordField("deadline", parseDateToInputValue(deadlineRaw), "Deadline");
  }

  recordField("budget", extractBudget(labeled, normalized), "Budget");

  return { fields, filledFieldLabels };
}

function collectParagraphText(node: Node): string {
  if (node.nodeType === 1) {
    const element = node as Element;
    const tag = element.localName;
    if (tag === "tab") return " ";
    if (tag === "br" || tag === "cr") return "\n";
    if (tag === "t") return element.textContent ?? "";
  }

  let result = "";
  for (let i = 0; i < node.childNodes.length; i += 1) {
    result += collectParagraphText(node.childNodes[i]);
  }
  return result;
}

export async function extractDocxTextClientSide(file: File): Promise<string> {
  const bytes = new Uint8Array(await file.arrayBuffer());
  const archive = unzipSync(bytes);
  const documentEntry = archive["word/document.xml"];
  if (!documentEntry) {
    throw new Error("The DOCX file does not contain a readable document body.");
  }

  const xml = strFromU8(documentEntry);
  const parsed = new DOMParser().parseFromString(xml, "application/xml");
  if (parsed.getElementsByTagName("parsererror").length > 0) {
    throw new Error("Unable to parse the DOCX document XML.");
  }

  const paragraphs = Array.from(parsed.getElementsByTagNameNS("*", "p"))
    .map((paragraph) =>
      collectParagraphText(paragraph)
        .replace(/[ \t]+/g, " ")
        .trim(),
    )
    .filter(Boolean);

  const text = paragraphs.join("\n").trim();
  if (!text) {
    throw new Error("No readable text was found in the DOCX file.");
  }

  return text;
}
