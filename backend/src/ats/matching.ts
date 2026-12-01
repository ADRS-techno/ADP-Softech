import type { ICandidate } from "../models/Candidate";
import type { ParsedJobRequirements } from "./jobParser";
import type { ParsedResume } from "./resumeParser";
import {
  findSkillEvidence,
  matchSkillWithContext,
  type SkillEvidenceSource,
  type SkillMatch,
} from "./skills";

export interface ATSMatch {
  matchedSkills: SkillMatch[];
  partialSkillMatches: SkillMatch[];
  missingSkills: string[];
  technologiesAnalysis: SkillMatch[];
  experienceAnalysis: {
    requiredMinimumYears: number;
    requiredMaximumYears: number;
    candidateYears?: number;
    source?: string;
    matched: boolean;
    gapYears: number;
    evidence?: string;
    explanation: string;
  };
  educationAnalysis: {
    required?: string;
    status: "matched" | "partial" | "missing" | "not_required";
    evidence?: string;
    explanation: string;
  };
  certificationsAnalysis: Array<{
    requirement: string;
    status: "matched" | "partial" | "missing";
    mandatory: boolean;
    evidence?: string;
    explanation: string;
  }>;
  responsibilitiesAnalysis: Array<{
    requirement: string;
    status: "matched" | "partial" | "missing";
    evidence: string[];
    explanation: string;
  }>;
  otherRequirementsAnalysis: Array<{
    requirement: string;
    status: "matched" | "partial" | "missing";
    mandatory: boolean;
    evidence?: string;
    explanation: string;
  }>;
  requirementEvidence: Array<{
    category: string;
    requirement: string;
    status: "matched" | "partial" | "missing";
    mandatory: boolean;
    evidence: string[];
    evidenceSource?: SkillEvidenceSource;
    explanation: string;
  }>;
  mandatoryRequirements: {
    passed: boolean;
    total: number;
    failed: number;
    failures: string[];
  };
}

const STOP_WORDS = new Set([
  "about", "able", "across", "and", "are", "as", "at", "be", "build",
  "building", "by", "candidate", "experience", "for", "from", "good", "have",
  "having", "in", "including", "into", "is", "it", "knowledge", "looking",
  "must", "of", "on", "or", "our", "required", "role", "should", "skill",
  "skills", "strong", "the", "their", "this", "to", "use", "using", "with",
  "work", "working", "years", "you",
]);

const keywordTerms = (value: string): string[] =>
  [
    ...new Set(
      value
        .toLowerCase()
        .match(/[a-z][a-z0-9+#.-]{2,}/g)
        ?.filter(
          (term) =>
            !STOP_WORDS.has(term) &&
            !/^\d+$/.test(term) &&
            term.length > 2
        ) ?? []
    ),
  ].slice(0, 20);

const findEvidenceForTerms = (
  text: string,
  terms: string[],
  minimumMatches = 1
): { evidence: string[]; matchedTerms: string[] } => {
  const lines = text.split(/\r?\n/).map((line) => line.trim()).filter(Boolean);
  const matchedTerms: string[] = [];
  const evidence: string[] = [];

  for (const term of terms) {
    const escaped = term.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const line = lines.find((candidate) =>
      new RegExp(`(^|[^a-z0-9+#])${escaped}($|[^a-z0-9+#])`, "i").test(
        candidate
      )
    );
    if (line) {
      matchedTerms.push(term);
      if (!evidence.includes(line)) evidence.push(line.slice(0, 240));
    }
  }

  return {
    evidence: matchedTerms.length >= minimumMatches ? evidence.slice(0, 3) : [],
    matchedTerms,
  };
};

const matchTextRequirement = (
  requirement: string,
  text: string,
  mandatory: boolean
): {
  requirement: string;
  status: "matched" | "partial" | "missing";
  mandatory: boolean;
  evidence?: string;
  explanation: string;
} => {
  const terms = keywordTerms(requirement);
  const matches = findEvidenceForTerms(text, terms);
  const ratio = terms.length ? matches.matchedTerms.length / terms.length : 0;
  const status =
    ratio >= 0.6
      ? "matched"
      : ratio > 0
        ? "partial"
        : "missing";

  return {
    requirement,
    status,
    mandatory,
    evidence: matches.evidence[0],
    explanation:
      status === "matched"
        ? "Relevant resume text covers the key terms in this requirement."
        : status === "partial"
          ? `Resume evidence covers ${matches.matchedTerms.length} of ${terms.length} key terms.`
          : "No relevant resume evidence was found for this requirement.",
  };
};

const matchEducation = (
  requirement: string | undefined,
  resume: ParsedResume
): ATSMatch["educationAnalysis"] => {
  if (!requirement) {
    return {
      status: "not_required",
      explanation: "The job does not specify an education requirement.",
    };
  }

  const evidence = findEvidenceForTerms(
    `${resume.education.join("\n")}\n${resume.text}`,
    keywordTerms(requirement),
    1
  );
  const terms = keywordTerms(requirement);
  const ratio = terms.length ? evidence.matchedTerms.length / terms.length : 0;
  const status =
    ratio >= 0.6
      ? "matched"
      : ratio > 0
        ? "partial"
        : "missing";

  return {
    required: requirement,
    status,
    evidence: evidence.evidence[0],
    explanation:
      status === "matched"
        ? "Resume education evidence aligns with the stated requirement."
        : status === "partial"
          ? "Some education requirement terms appear in the resume, but equivalence needs recruiter review."
          : "No education evidence matching the stated requirement was found.",
  };
};

export const matchResumeToJob = (
  resume: ParsedResume,
  candidate: Pick<ICandidate, "totalExperience" | "relevantExperience">,
  requirements: ParsedJobRequirements
): ATSMatch => {
  const allSkills = [
    ...new Set([...resume.technicalSkills, ...resume.skills]),
  ];
  const skillMatches = [
    ...requirements.mandatorySkills,
    ...requirements.preferredSkills,
  ].map((requirement) =>
    matchSkillWithContext(requirement, resume.evidenceSections, allSkills)
  );
  const matchedSkills = skillMatches.filter(
    (match) => match.status === "matched"
  );
  const partialSkillMatches = skillMatches.filter(
    (match) => match.status === "partial"
  );
  const missingSkills = skillMatches
    .filter((match) => match.status === "missing")
    .map((match) => match.requirement);

  const technologiesAnalysis = requirements.technologies.map((requirement) =>
    matchSkillWithContext(
      requirement,
      resume.evidenceSections,
      resume.technologies
    )
  );

  const candidateYears =
    resume.relevantExperienceYears ??
    (Number.isFinite(candidate.relevantExperience)
      ? candidate.relevantExperience
      : undefined) ??
    resume.totalExperienceYears ??
    (Number.isFinite(candidate.totalExperience)
      ? candidate.totalExperience
      : undefined);
  const experienceSource = resume.relevantExperienceYears !== undefined
    ? "resume_explicit_relevant"
    : candidate.relevantExperience !== undefined
      ? "candidate_record_relevant"
      : resume.experienceSource ??
        (candidateYears !== undefined ? "candidate_record" : undefined);
  const requiredMinimumYears = requirements.requiredExperience.minimum;
  const matchedExperience =
    requiredMinimumYears === 0 ||
    (candidateYears !== undefined && candidateYears >= requiredMinimumYears);
  const gapYears =
    candidateYears === undefined
      ? requiredMinimumYears
      : Math.max(0, requiredMinimumYears - candidateYears);
  const experienceEvidence =
    (experienceSource?.startsWith("candidate_record")
      ? undefined
      : findEvidenceForTerms(
      `${resume.workExperience.join("\n")}\n${resume.text}`,
      ["experience", "years"],
      1
    ).evidence[0]);
  const experienceAnalysis: ATSMatch["experienceAnalysis"] = {
    requiredMinimumYears,
    requiredMaximumYears: requirements.requiredExperience.maximum,
    candidateYears,
    source: experienceSource,
    matched: matchedExperience,
    gapYears,
    evidence: experienceEvidence,
    explanation:
      candidateYears === undefined
        ? `The resume does not state total experience; ${requiredMinimumYears} years are required.`
        : experienceSource?.startsWith("candidate_record")
          ? `${candidateYears} years are listed in the candidate record against a ${requiredMinimumYears}-year minimum.`
        : matchedExperience
          ? `${candidateYears} years are recorded against a ${requiredMinimumYears}-year minimum.`
          : `The recorded ${candidateYears} years are ${gapYears} years below the ${requiredMinimumYears}-year minimum.`,
  };

  const educationAnalysis = matchEducation(requirements.education, resume);
  const certificationsAnalysis = requirements.certifications.map(
    (requirement) => {
      const mandatory = /\b(must|required|mandatory)\b/i.test(requirement);
      return matchTextRequirement(
        requirement,
        `${resume.certifications.join("\n")}\n${resume.text}`,
        mandatory
      );
    }
  );
  const responsibilitiesAnalysis = requirements.responsibilities.map(
    (requirement): ATSMatch["responsibilitiesAnalysis"][number] => {
      const terms = keywordTerms(requirement);
      const matches = findEvidenceForTerms(
        `${resume.workExperience.join("\n")}\n${resume.projects.join("\n")}`,
        terms
      );
      const ratio = terms.length
        ? matches.matchedTerms.length / terms.length
        : 0;
      const status =
        ratio >= 0.6
          ? "matched"
          : ratio > 0
            ? "partial"
            : "missing";
      return {
        requirement,
        status,
        evidence: matches.evidence,
        explanation:
          status === "matched"
            ? "Work or project experience contains substantial evidence related to this responsibility."
            : status === "partial"
              ? `Work or project evidence covers ${matches.matchedTerms.length} of ${terms.length} key terms.`
              : "No work or project evidence related to this responsibility was found.",
      };
    }
  );
  const otherRequirementsAnalysis = requirements.otherRequirements.map(
    ({ text, mandatory }) =>
      matchTextRequirement(text, resume.text, mandatory)
  );

  const requirementEvidence: ATSMatch["requirementEvidence"] = [
    ...skillMatches.map(
      (match, index): ATSMatch["requirementEvidence"][number] => ({
      category: "technicalSkills",
      requirement: match.requirement,
      status: match.status,
      mandatory: index < requirements.mandatorySkills.length,
      evidence: match.evidence ? [match.evidence] : [],
      evidenceSource: match.evidenceSource,
      explanation: match.explanation,
    })),
    ...technologiesAnalysis.map(
      (match): ATSMatch["requirementEvidence"][number] => ({
      category: "requiredTechnologies",
      requirement: match.requirement,
      status: match.status,
      mandatory: false,
      evidence: match.evidence ? [match.evidence] : [],
      evidenceSource: match.evidenceSource,
      explanation: match.explanation,
    })),
    {
      category: "relevantExperience",
      requirement: `${requiredMinimumYears} years minimum`,
      status: matchedExperience ? "matched" : "missing",
      mandatory: requiredMinimumYears > 0,
      evidence: experienceEvidence ? [experienceEvidence] : [],
      explanation: experienceAnalysis.explanation,
    },
    ...(requirements.education
      ? [
          {
            category: "education",
            requirement: requirements.education,
            status:
              educationAnalysis.status === "not_required"
                ? "matched" as const
                : educationAnalysis.status,
            mandatory: true,
            evidence: educationAnalysis.evidence
              ? [educationAnalysis.evidence]
              : [],
            explanation: educationAnalysis.explanation,
          },
        ]
      : []),
    ...certificationsAnalysis.map(
      (analysis): ATSMatch["requirementEvidence"][number] => ({
      category: "certifications",
      requirement: analysis.requirement,
      status: analysis.status,
      mandatory: analysis.mandatory,
      evidence: analysis.evidence ? [analysis.evidence] : [],
      explanation: analysis.explanation,
    })),
    ...responsibilitiesAnalysis.map(
      (analysis): ATSMatch["requirementEvidence"][number] => ({
      category: "responsibilities",
      requirement: analysis.requirement,
      status: analysis.status,
      mandatory: false,
      evidence: analysis.evidence,
      explanation: analysis.explanation,
    })),
    ...otherRequirementsAnalysis.map(
      (analysis): ATSMatch["requirementEvidence"][number] => ({
      category: "otherRequirements",
      requirement: analysis.requirement,
      status: analysis.status,
      mandatory: analysis.mandatory,
      evidence: analysis.evidence ? [analysis.evidence] : [],
      explanation: analysis.explanation,
    })),
  ];

  const mandatoryFailures = requirementEvidence
    .filter(
      (requirement) =>
        requirement.mandatory && requirement.status !== "matched"
    )
    .map((requirement) => requirement.requirement);

  return {
    matchedSkills,
    partialSkillMatches,
    missingSkills,
    technologiesAnalysis,
    experienceAnalysis,
    educationAnalysis,
    certificationsAnalysis,
    responsibilitiesAnalysis,
    otherRequirementsAnalysis,
    requirementEvidence,
    mandatoryRequirements: {
      passed: mandatoryFailures.length === 0,
      total: requirementEvidence.filter((item) => item.mandatory).length,
      failed: mandatoryFailures.length,
      failures: mandatoryFailures,
    },
  };
};

export const getEvidenceForSkill = (
  text: string,
  skill: string
): string | undefined => findSkillEvidence(text, skill);
