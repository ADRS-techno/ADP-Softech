const SKILL_ALIASES: Record<string, string[]> = {
  javascript: ["javascript", "js", "ecmascript", "es6"],
  typescript: ["typescript", "ts"],
  "node.js": ["node.js", "nodejs", "node"],
  "react.js": ["react", "react.js", "reactjs"],
  "next.js": ["next.js", "nextjs"],
  "vue.js": ["vue", "vue.js", "vuejs"],
  "angular": ["angular", "angularjs"],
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
  "rest api": ["rest api", "restful api", "rest"],
  "graphql": ["graphql", "graph ql"],
  "spring boot": ["spring boot"],
  "spring framework": ["spring framework", "spring"],
  "ruby on rails": ["ruby on rails", "rails"],
  "objective-c": ["objective-c", "objective c"],
};

const SKILL_CATALOG = [
  "Java", "Python", "JavaScript", "TypeScript", "C", "C++", "C#", ".NET",
  "PHP", "Ruby", "Go", "Golang", "Rust", "Kotlin", "Swift", "Scala",
  "Node.js", "React.js", "Next.js", "Vue.js", "Angular", "Svelte",
  "Express.js", "NestJS", "Django", "Flask", "FastAPI", "Spring Boot",
  "Spring Framework", "ASP.NET", "Ruby on Rails", "HTML", "CSS", "Tailwind CSS",
  "Bootstrap", "SQL", "PostgreSQL", "MySQL", "Microsoft SQL Server", "SQLite",
  "MongoDB", "Redis", "Elasticsearch", "DynamoDB", "Firebase", "Prisma",
  "Mongoose", "REST API", "GraphQL", "gRPC", "Docker", "Kubernetes",
  "Jenkins", "GitHub Actions", "GitLab CI", "CI/CD", "Terraform", "Ansible",
  "Amazon Web Services", "Microsoft Azure", "Google Cloud Platform", "Linux",
  "Git", "Machine Learning", "Artificial Intelligence", "TensorFlow",
  "PyTorch", "scikit-learn", "Pandas", "NumPy", "Apache Spark", "Kafka",
  "RabbitMQ", "Jest", "Cypress", "Playwright", "Selenium", "Agile", "Scrum",
  "Tableau", "Power BI", "Figma", "Swift", "Objective-C", "React Native",
  "Flutter", "Android", "iOS",
];

const RELATED_SKILLS: Record<string, string[]> = {
  typescript: ["javascript"],
  javascript: ["typescript"],
  "react.js": ["next.js"],
  "next.js": ["react.js"],
  sql: ["postgresql", "mysql", "microsoft sql server", "sqlite"],
  postgresql: ["sql"],
  mysql: ["sql"],
  "microsoft sql server": ["sql"],
  sqlite: ["sql"],
  "machine learning": ["scikit-learn", "tensorflow", "pytorch"],
  "scikit-learn": ["machine learning"],
  tensorflow: ["machine learning"],
  pytorch: ["machine learning"],
  "spring boot": ["spring framework"],
  "spring framework": ["spring boot"],
};

const escapeRegex = (value: string): string =>
  value.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

const normalize = (value: string): string =>
  value.toLowerCase().replace(/[^a-z0-9+#.]+/g, " ").trim();

const aliasEntries = Object.entries(SKILL_ALIASES).map(
  ([canonical, aliases]) => ({
    canonical,
    aliases: aliases.map(normalize),
  })
);

export const canonicalizeSkill = (skill: string): string => {
  const normalized = normalize(skill);
  return (
    aliasEntries.find((entry) => entry.aliases.includes(normalized))
      ?.canonical ?? normalized
  );
};

export const findSkillEvidence = (
  text: string,
  skill: string
): string | undefined => {
  const canonical = canonicalizeSkill(skill);
  const aliases =
    aliasEntries.find((entry) => entry.canonical === canonical)?.aliases ??
    [normalize(skill)];
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);

  for (const line of lines) {
    if (
      aliases.some((alias) =>
        new RegExp(
          `(^|[^a-z0-9+#])${escapeRegex(alias)}($|[^a-z0-9+#])`,
          "i"
        ).test(normalize(line))
      )
    ) {
      return line.slice(0, 240);
    }
  }

  return undefined;
};

export const extractSkillMentions = (text: string): string[] => {
  const normalizedText = normalize(text);
  return SKILL_CATALOG.filter((skill) => {
    const aliases =
      aliasEntries.find((entry) => entry.canonical === canonicalizeSkill(skill))
        ?.aliases ?? [normalize(skill)];
    return aliases.some((alias) =>
      new RegExp(
        `(^|[^a-z0-9+#])${escapeRegex(alias)}($|[^a-z0-9+#])`,
        "i"
      ).test(normalizedText)
    );
  }).filter(
    (skill, index, skills) =>
      skills.findIndex(
        (candidate) =>
          canonicalizeSkill(candidate) === canonicalizeSkill(skill)
      ) === index
  );
};

export interface SkillMatch {
  requirement: string;
  status: "matched" | "partial" | "missing";
  candidateSkill?: string;
  evidence?: string;
  evidenceSource?: SkillEvidenceSource;
  evidenceStrength?: "demonstrated" | "mentioned";
  explanation: string;
}

export type SkillEvidenceSource =
  | "skills_list"
  | "work_experience"
  | "projects"
  | "certifications"
  | "education"
  | "general";

export interface SkillEvidenceSection {
  source: SkillEvidenceSource;
  text: string;
}

interface SkillEvidenceOccurrence {
  source: SkillEvidenceSource;
  evidence: string;
  demonstrated: boolean;
}

const demonstrationPattern =
  /\b(built|developed|implemented|designed|deployed|maintained|configured|integrated|automated|tested|engineered|architected|optimized|migrated|debugged|administered|authored|operated|used|using|worked with|hands[- ]on)\b/i;
const ambiguousShortAliases = new Set(["c", "go", "ai", "ml", "js", "ts"]);

const getSkillEvidenceMatches = (
  text: string,
  skill: string
): Array<{ line: string; alias: string }> => {
  const canonical = canonicalizeSkill(skill);
  const aliases =
    aliasEntries.find((entry) => entry.canonical === canonical)?.aliases ??
    [normalize(skill)];
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const matches: Array<{ line: string; alias: string }> = [];

  for (const line of lines) {
    const normalizedLine = normalize(line);
    for (const alias of aliases) {
      if (
        new RegExp(
          `(^|[^a-z0-9+#])${escapeRegex(alias)}($|[^a-z0-9+#])`,
          "i"
        ).test(normalizedLine)
      ) {
        matches.push({ line: line.slice(0, 240), alias });
        break;
      }
    }
  }

  return matches;
};

const isDemonstratedSource = (
  source: SkillEvidenceSource,
  evidence: string
): boolean =>
  (source === "work_experience" || source === "projects") &&
  demonstrationPattern.test(evidence);

const findBestSkillEvidence = (
  skill: string,
  sections: SkillEvidenceSection[]
): SkillEvidenceOccurrence | undefined => {
  const occurrences = sections.flatMap((section) =>
    getSkillEvidenceMatches(section.text, skill)
      .filter(({ alias, line }) => {
        if (!ambiguousShortAliases.has(alias)) return true;
        if (section.source === "skills_list") return true;
        return isDemonstratedSource(section.source, line);
      })
      .map(({ line }) => ({
        source: section.source,
        evidence: line,
        demonstrated: isDemonstratedSource(section.source, line),
      }))
  );
  const sourcePriority: SkillEvidenceSource[] = [
    "work_experience",
    "projects",
    "skills_list",
    "certifications",
    "education",
    "general",
  ];

  return occurrences.sort((left, right) => {
    if (left.demonstrated !== right.demonstrated) {
      return left.demonstrated ? -1 : 1;
    }
    return sourcePriority.indexOf(left.source) - sourcePriority.indexOf(right.source);
  })[0];
};

export const matchSkillWithContext = (
  requirement: string,
  sections: SkillEvidenceSection[],
  candidateSkills: string[]
): SkillMatch => {
  const direct = findBestSkillEvidence(requirement, sections);
  if (direct) {
    const status = direct.demonstrated ? "matched" : "partial";
    const explanation =
      direct.source === "work_experience" && direct.demonstrated
        ? "The resume describes direct skill use in professional experience."
        : direct.source === "projects" && direct.demonstrated
          ? "The resume describes direct skill use in a project; this is project evidence, not proof of professional proficiency."
          : direct.source === "skills_list"
            ? "The skill appears in the resume skills list, but no project or professional-use evidence was found."
            : direct.source === "education" ||
                direct.source === "certifications"
              ? `The skill is mentioned in ${direct.source}, but no project or professional-use evidence was found.`
              : "The skill is mentioned in general resume text without clear project or professional-use evidence.";

    return {
      requirement,
      status,
      candidateSkill: requirement,
      evidence: direct.evidence,
      evidenceSource: direct.source,
      evidenceStrength: direct.demonstrated ? "demonstrated" : "mentioned",
      explanation,
    };
  }

  const requiredCanonical = canonicalizeSkill(requirement);
  const related = candidateSkills.find((candidate) =>
    RELATED_SKILLS[requiredCanonical]?.includes(canonicalizeSkill(candidate))
  );
  const relatedEvidence = related
    ? findBestSkillEvidence(related, sections)
    : undefined;
  if (related && relatedEvidence) {
    return {
      requirement,
      status: "partial",
      candidateSkill: related,
      evidence: relatedEvidence.evidence,
      evidenceSource: relatedEvidence.source,
      evidenceStrength: relatedEvidence.demonstrated
        ? "demonstrated"
        : "mentioned",
      explanation: `${related} is related to ${requirement}, but is not direct evidence of it.`,
    };
  }

  return {
    requirement,
    status: "missing",
    explanation: `No direct or specifically related evidence for ${requirement} was found.`,
  };
};

export const matchSkill = (
  requirement: string,
  resumeText: string,
  candidateSkills: string[]
): SkillMatch => {
  const requiredCanonical = canonicalizeSkill(requirement);
  const exact = candidateSkills.find(
    (candidate) => canonicalizeSkill(candidate) === requiredCanonical
  );
  const directEvidence = findSkillEvidence(resumeText, requirement);

  if (exact || directEvidence) {
    return {
      requirement,
      status: "matched",
      candidateSkill: exact ?? requirement,
      evidence: directEvidence,
      explanation: `The resume explicitly mentions ${exact ?? requirement}.`,
    };
  }

  const related = candidateSkills.find((candidate) => {
    const candidateCanonical = canonicalizeSkill(candidate);
    return (
      RELATED_SKILLS[requiredCanonical]?.includes(candidateCanonical) === true
    );
  });

  if (related) {
    return {
      requirement,
      status: "partial",
      candidateSkill: related,
      evidence: findSkillEvidence(resumeText, related),
      explanation: `${related} is related to ${requirement}, but is not direct evidence of it.`,
    };
  }

  return {
    requirement,
    status: "missing",
    explanation: `No direct or specifically related evidence for ${requirement} was found.`,
  };
};
