import type { IJob } from "../models/Job";
import { extractSkillMentions } from "./skills";

export interface JobSnapshot {
  jobTitle: string;
  jobId: string;
  jobVersion: string;
  minExperience: number;
  maxExperience: number;
  mandatorySkills: string[];
  preferredSkills: string[];
  responsibilities: string;
  education: string;
  eligibility: string;
  publicJD: string;
}

type JobRequirementsInput = Pick<
  IJob,
  | "jobTitle"
  | "jobId"
  | "minExperience"
  | "maxExperience"
  | "mandatorySkills"
  | "preferredSkills"
  | "responsibilities"
  | "education"
  | "eligibility"
  | "publicJD"
>;

export interface ParsedJobRequirements {
  jobTitle: string;
  mandatorySkills: string[];
  preferredSkills: string[];
  requiredExperience: {
    minimum: number;
    maximum: number;
  };
  education?: string;
  responsibilities: string[];
  technologies: string[];
  certifications: string[];
  otherRequirements: Array<{
    text: string;
    mandatory: boolean;
  }>;
  publicDescription?: string;
}

const unique = (values: string[]): string[] =>
  [...new Set(values.map((value) => value.trim()).filter(Boolean))];

const splitSentences = (value: string | undefined): string[] =>
  (value ?? "")
    .split(/\n|(?<=[.!?;])\s+/)
    .map((sentence) => sentence.replace(/^[\s•*-]+/, "").trim())
    .filter((sentence) => sentence.length > 10)
    .slice(0, 80);

export const createJobSnapshot = (
  job: JobRequirementsInput,
  jobVersion: string
): JobSnapshot => ({
  jobTitle: job.jobTitle,
  jobId: job.jobId,
  jobVersion,
  minExperience: job.minExperience,
  maxExperience: job.maxExperience,
  mandatorySkills: [...job.mandatorySkills],
  preferredSkills: [...job.preferredSkills],
  responsibilities: job.responsibilities ?? "",
  education: job.education ?? "",
  eligibility: job.eligibility ?? "",
  publicJD: job.publicJD ?? "",
});

export const parseJobRequirements = (
  job: JobRequirementsInput
): ParsedJobRequirements => {
  const description = job.publicJD ?? "";
  const responsibilities = splitSentences(job.responsibilities);
  const eligibilitySentences = splitSentences(job.eligibility);
  const descriptionLines = splitSentences(description);
  const otherEligibilityPattern =
    /\b(work authorization|work permit|citizenship|security clearance|clearance|visa|language|travel|relocat|location|onsite|on-site|availability|shift)\b/i;
  const structuredRequirementPattern =
    /\b(experience|years?|skills?|technology|technologies|education|degree|diploma|certification|certified|certificate)\b/i;

  const certificationSources = [
    ...eligibilitySentences,
    ...descriptionLines,
  ].filter((line) =>
    /\b(certification|certified|certificate|license|licence)\b/i.test(line)
  );

  const otherRequirements = [
    ...eligibilitySentences.filter(
      (line) =>
        otherEligibilityPattern.test(line) ||
        !structuredRequirementPattern.test(line)
    ),
    ...descriptionLines.filter(
      (line) =>
        otherEligibilityPattern.test(line) &&
        !structuredRequirementPattern.test(line)
    ),
  ]
    .filter(
      (requirement, index, list) =>
        list.findIndex(
          (other) => other.toLowerCase() === requirement.toLowerCase()
        ) === index
    )
    .map((text) => ({
      text,
      mandatory: /\b(must|required|mandatory)\b/i.test(text),
    }));

  const specifiedSkills = new Set(
    [...job.mandatorySkills, ...job.preferredSkills].map((skill) =>
      skill.toLowerCase()
    )
  );
  const technologies = extractSkillMentions(
    `${description}\n${responsibilities.join("\n")}`
  ).filter((skill) => !specifiedSkills.has(skill.toLowerCase()));

  return {
    jobTitle: job.jobTitle,
    mandatorySkills: unique(job.mandatorySkills),
    preferredSkills: unique(job.preferredSkills),
    requiredExperience: {
      minimum: job.minExperience,
      maximum: job.maxExperience,
    },
    education: job.education?.trim() || undefined,
    responsibilities,
    technologies,
    certifications: unique(certificationSources),
    otherRequirements,
    publicDescription: description || undefined,
  };
};
