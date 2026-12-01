import mammoth from "mammoth";
import { PDFParse } from "pdf-parse";
import {
  extractSkillMentions,
  type SkillEvidenceSection,
} from "./skills";

const SECTION_NAMES: Record<string, string> = {
  education: "education",
  academics: "education",
  qualification: "education",
  qualifications: "education",
  experience: "experience",
  "work experience": "experience",
  "professional experience": "experience",
  employment: "experience",
  "employment history": "experience",
  "work history": "experience",
  projects: "projects",
  "personal projects": "projects",
  "academic projects": "projects",
  certification: "certifications",
  certifications: "certifications",
  "licenses and certifications": "certifications",
  skills: "skills",
  "technical skills": "skills",
  "core skills": "skills",
  achievements: "achievements",
  accomplishments: "achievements",
  awards: "achievements",
};

export class ResumeExtractionError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ResumeExtractionError";
  }
}

export interface ParsedResume {
  fullName?: string;
  email?: string;
  phone?: string;
  skills: string[];
  technicalSkills: string[];
  education: string[];
  certifications: string[];
  workExperience: string[];
  totalExperienceYears?: number;
  relevantExperienceYears?: number;
  experienceSource?: "resume_explicit" | "resume_date_ranges";
  projects: string[];
  technologies: string[];
  achievements: string[];
  evidenceSections: SkillEvidenceSection[];
  text: string;
}

export const extractResumeText = async (
  fileBuffer: Buffer,
  mimeType: string
): Promise<string> => {
  if (!fileBuffer.length) {
    throw new ResumeExtractionError("The stored resume file is empty.");
  }

  let text: string;

  if (mimeType === "application/pdf") {
    const parser = new PDFParse({
      data: new Uint8Array(fileBuffer),
      isEvalSupported: false,
      stopAtErrors: true,
    });

    try {
      const result = await parser.getText({ first: 100, pageJoiner: "\n" });
      if (result.total > 100) {
        throw new ResumeExtractionError(
          "PDF resumes longer than 100 pages cannot be analyzed."
        );
      }
      text = result.text;
    } catch {
      throw new ResumeExtractionError(
        "The PDF could not be read. It may be malformed, encrypted, image-only, or longer than 100 pages."
      );
    } finally {
      await parser.destroy();
    }
  } else if (
    mimeType ===
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
  ) {
    try {
      text = (await mammoth.extractRawText({ buffer: fileBuffer })).value;
    } catch {
      throw new ResumeExtractionError(
        "The DOCX file could not be read because it is malformed or unsupported."
      );
    }
  } else {
    throw new ResumeExtractionError(
      "ATS extraction supports PDF and DOCX resumes only."
    );
  }

  const cleanedText = text
    .replace(/\u0000/g, " ")
    .replace(/\r\n?/g, "\n")
    .replace(/[ \t]+/g, " ")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  if (!cleanedText) {
    throw new ResumeExtractionError(
      "No readable text was found in the resume."
    );
  }
  if (cleanedText.length > 1_000_000) {
    throw new ResumeExtractionError(
      "The extracted resume text exceeds the supported analysis size."
    );
  }

  return cleanedText;
};

const normalizeHeader = (line: string): string =>
  line
    .replace(/^[\s#*•-]+/, "")
    .replace(/:$/, "")
    .trim()
    .toLowerCase();

const extractSections = (text: string): Map<string, string[]> => {
  const sections = new Map<string, string[]>();
  let currentSection = "header";
  sections.set(currentSection, []);

  for (const rawLine of text.split("\n")) {
    const line = rawLine.trim();
    if (!line) continue;

    const header = SECTION_NAMES[normalizeHeader(line)];
    if (header) {
      currentSection = header;
      if (!sections.has(header)) sections.set(header, []);
      continue;
    }

    sections.get(currentSection)?.push(line);
  }

  return sections;
};

const cleanSectionLines = (lines: string[] | undefined): string[] =>
  (lines ?? [])
    .map((line) => line.replace(/^[\s•*-]+/, "").trim())
    .filter((line) => line.length > 1)
    .slice(0, 60);

const explicitExperienceYears = (text: string): number | undefined => {
  const matches = [
    ...text.matchAll(
      /\b(\d{1,2}(?:\.\d{1,2})?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?(?:relevant\s+|professional\s+)?experience\b/gi
    ),
  ];
  const values = matches
    .map((match) => Number(match[1]))
    .filter((value) => Number.isFinite(value) && value >= 0 && value <= 60);
  return values.length ? Math.max(...values) : undefined;
};

const explicitRelevantExperienceYears = (text: string): number | undefined => {
  const matches = [
    ...text.matchAll(
      /\b(\d{1,2}(?:\.\d{1,2})?)\s*\+?\s*(?:years?|yrs?)\s+(?:of\s+)?relevant\s+experience\b/gi
    ),
  ];
  const values = matches
    .map((match) => Number(match[1]))
    .filter((value) => Number.isFinite(value) && value >= 0 && value <= 60);
  return values.length ? Math.max(...values) : undefined;
};

const inferredExperienceYears = (lines: string[]): number | undefined => {
  const yearRanges: Array<[number, number]> = [];
  const currentYear = new Date().getFullYear();
  const rangePattern =
    /\b((?:19|20)\d{2})\s*(?:-|–|—|to)\s*((?:19|20)\d{2}|present|current|now)\b/gi;

  for (const line of lines) {
    for (const match of line.matchAll(rangePattern)) {
      const start = Number(match[1]);
      const end =
        /^(present|current|now)$/i.test(match[2]) ? currentYear : Number(match[2]);
      if (start >= 1970 && end >= start && end <= currentYear) {
        yearRanges.push([start, end]);
      }
    }
  }

  if (!yearRanges.length) return undefined;
  yearRanges.sort((left, right) => left[0] - right[0]);

  let totalMonths = 0;
  let [rangeStart, rangeEnd] = yearRanges[0];
  for (const [start, end] of yearRanges.slice(1)) {
    if (start <= rangeEnd) {
      rangeEnd = Math.max(rangeEnd, end);
    } else {
      totalMonths += (rangeEnd - rangeStart) * 12;
      rangeStart = start;
      rangeEnd = end;
    }
  }
  totalMonths += (rangeEnd - rangeStart) * 12;

  const years = Math.round((totalMonths / 12) * 10) / 10;
  return years > 0 && years <= 60 ? years : undefined;
};

const extractName = (lines: string[]): string | undefined => {
  const explicitName = lines.find((line) => /^name\s*:/i.test(line));
  if (explicitName) {
    const name = explicitName.replace(/^name\s*:\s*/i, "").trim();
    return name || undefined;
  }

  const firstLine = lines.find(
    (line) =>
      !line.includes("@") &&
      !/\d/.test(line) &&
      !/^(resume|curriculum vitae|cv|profile|summary|objective)$/i.test(line) &&
      /^[a-z][a-z .'-]{2,60}$/i.test(line)
  );
  return firstLine?.trim();
};

const uniqueLines = (lines: string[]): string[] =>
  [...new Set(lines.map((line) => line.trim()).filter(Boolean))].slice(0, 40);

export const parseResumeText = (text: string): ParsedResume => {
  const sections = extractSections(text);
  const headerLines = cleanSectionLines(sections.get("header"));
  const workExperience = cleanSectionLines(sections.get("experience"));
  const projectLines = cleanSectionLines(sections.get("projects"));
  const skillsSection = cleanSectionLines(sections.get("skills"));
  const explicitYears = explicitExperienceYears(text);
  const relevantYears = explicitRelevantExperienceYears(text);
  const inferredYears = inferredExperienceYears(workExperience);
  const totalExperienceYears = explicitYears ?? inferredYears;
  const email = text.match(/\b[A-Z0-9._%+-]+@[A-Z0-9.-]+\.[A-Z]{2,}\b/i)?.[0];
  const phone = text.match(
    /(?:\+\d{1,3}[\s.-]?)?(?:\(?\d{2,4}\)?[\s.-]?)?\d{3,4}[\s.-]?\d{4}\b/
  )?.[0];
  const technicalSkills = extractSkillMentions(
    `${skillsSection.join("\n")}\n${text}`
  );

  return {
    fullName: extractName(headerLines),
    email,
    phone,
    skills: uniqueLines([
      ...skillsSection.flatMap((line) =>
        line.split(/[,;|•]/).map((part) => part.trim())
      ),
      ...technicalSkills,
    ]),
    technicalSkills,
    education: cleanSectionLines(sections.get("education")),
    certifications: uniqueLines(
      cleanSectionLines(sections.get("certifications")).concat(
        text
          .split("\n")
          .map((line) => line.trim())
          .filter((line) =>
            /\b(certified|certification|certificate|license|licence)\b/i.test(
              line
            )
          )
      )
    ),
    workExperience,
    totalExperienceYears,
    relevantExperienceYears: relevantYears,
    experienceSource: explicitYears
      ? "resume_explicit"
      : inferredYears
        ? "resume_date_ranges"
        : undefined,
    projects: projectLines,
    technologies: extractSkillMentions(
      `${projectLines.join("\n")}\n${workExperience.join("\n")}`
    ),
    achievements: cleanSectionLines(sections.get("achievements")),
    evidenceSections: [
      { source: "skills_list", text: skillsSection.join("\n") },
      { source: "work_experience", text: workExperience.join("\n") },
      { source: "projects", text: projectLines.join("\n") },
      {
        source: "certifications",
        text: cleanSectionLines(sections.get("certifications")).join("\n"),
      },
      {
        source: "education",
        text: cleanSectionLines(sections.get("education")).join("\n"),
      },
      {
        source: "general",
        text: [
          ...headerLines,
          ...cleanSectionLines(sections.get("achievements")),
        ].join("\n"),
      },
    ],
    text,
  };
};
