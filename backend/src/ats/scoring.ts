import {
  getScoreBand,
  type ATSCategoryKey,
  type ATSConfiguration,
} from "./config";
import type { ParsedJobRequirements } from "./jobParser";
import type { ATSMatch } from "./matching";
import type { ParsedResume } from "./resumeParser";

const CATEGORY_NAMES: Record<ATSCategoryKey, string> = {
  technicalSkills: "Technical Skills",
  relevantExperience: "Relevant Experience",
  requiredTechnologies: "Required Technologies",
  responsibilities: "Responsibilities / Project Experience",
  educationCertifications: "Education / Certifications",
  otherRequirements: "Other JD Requirements",
};

const scoreMatches = (
  matches: Array<{ status: "matched" | "partial" | "missing" }>,
  noCriteriaExplanation: string
): { score: number; explanation: string } => {
  if (!matches.length) {
    return { score: 100, explanation: noCriteriaExplanation };
  }

  const score =
    matches.reduce(
      (total, match) =>
        total +
        (match.status === "matched"
          ? 100
          : match.status === "partial"
            ? 50
            : 0),
      0
    ) / matches.length;
  const matched = matches.filter((match) => match.status === "matched").length;
  const partial = matches.filter((match) => match.status === "partial").length;
  const missing = matches.length - matched - partial;

  return {
    score: Math.round(score * 100) / 100,
    explanation: `${matched} matched, ${partial} partial, and ${missing} missing out of ${matches.length} criteria; partial evidence receives half credit.`,
  };
};

export interface ATSScoringResult {
  overallScore: number;
  scoreBand: ReturnType<typeof getScoreBand>;
  categoryScores: Array<{
    category: ATSCategoryKey;
    name: string;
    weight: number;
    score: number;
    weightedScore: number;
    explanation: string;
  }>;
  automatedSummary: string;
  suggestedScreeningQuestions: string[];
  confidence: {
    score: number;
    label: "high" | "medium" | "low";
    coverage: string[];
  };
}

export const scoreATSMatch = (
  match: ATSMatch,
  requirements: ParsedJobRequirements,
  resume: ParsedResume,
  configuration: ATSConfiguration
): ATSScoringResult => {
  const technical = scoreMatches(
    [
      ...match.matchedSkills.map(() => ({ status: "matched" as const })),
      ...match.partialSkillMatches.map(() => ({ status: "partial" as const })),
      ...match.missingSkills.map(() => ({ status: "missing" as const })),
    ],
    "No mandatory or preferred skills were specified."
  );
  const experienceScore =
    match.experienceAnalysis.requiredMinimumYears === 0
      ? 100
      : match.experienceAnalysis.candidateYears === undefined
        ? 0
        : Math.min(
            100,
            Math.round(
              (match.experienceAnalysis.candidateYears /
                match.experienceAnalysis.requiredMinimumYears) *
                100
            )
          );
  const technologies = scoreMatches(
    match.technologiesAnalysis,
    "No separate required technologies were identified in the job description."
  );
  const responsibilities = scoreMatches(
    match.responsibilitiesAnalysis,
    "The job does not specify responsibilities to compare."
  );
  const educationAndCertifications = scoreMatches(
    [
      ...(match.educationAnalysis.status === "not_required"
        ? []
        : [{ status: match.educationAnalysis.status }]),
      ...match.certificationsAnalysis,
    ],
    "No education or certification requirements were specified."
  );
  const otherRequirements = scoreMatches(
    match.otherRequirementsAnalysis,
    "No additional eligibility requirements were specified."
  );

  const scores: Record<
    ATSCategoryKey,
    { score: number; explanation: string }
  > = {
    technicalSkills: technical,
    relevantExperience: {
      score: experienceScore,
      explanation: match.experienceAnalysis.explanation,
    },
    requiredTechnologies: technologies,
    responsibilities,
    educationCertifications: educationAndCertifications,
    otherRequirements,
  };

  const categoryScores = Object.entries(scores).map(([key, result]) => {
    const category = key as ATSCategoryKey;
    const weight = configuration.weights[category];
    return {
      category,
      name: CATEGORY_NAMES[category],
      weight,
      score: result.score,
      weightedScore:
        Math.round(((result.score * weight) / 100) * 100) / 100,
      explanation: result.explanation,
    };
  });
  const overallScore =
    Math.round(
      categoryScores.reduce(
        (total, category) => total + category.weightedScore,
        0
      ) * 100
    ) / 100;
  const scoreBand = getScoreBand(overallScore, configuration.scoreBands);

  const coverage: string[] = [];
  const availableSignals = [
    { label: "Technical skills", present: resume.technicalSkills.length > 0 },
    {
      label: "Experience history",
      present:
        resume.workExperience.length > 0 ||
        resume.totalExperienceYears !== undefined ||
        resume.relevantExperienceYears !== undefined,
    },
    { label: "Education", present: resume.education.length > 0 },
    { label: "Certifications", present: resume.certifications.length > 0 },
    { label: "Projects", present: resume.projects.length > 0 },
    { label: "Achievements", present: resume.achievements.length > 0 },
  ];
  for (const signal of availableSignals) {
    if (signal.present) coverage.push(signal.label);
  }
  const confidenceScore = Math.round(
    (coverage.length / availableSignals.length) * 100
  );
  const confidenceLabel =
    confidenceScore >= 75 ? "high" : confidenceScore >= 40 ? "medium" : "low";

  const matchedCount = match.requirementEvidence.filter(
    (item) => item.status === "matched"
  ).length;
  const evaluatedCount = match.requirementEvidence.length;
  const mandatorySummary = match.mandatoryRequirements.passed
    ? "No mandatory requirement failures were identified."
    : `Mandatory requirements not met: ${match.mandatoryRequirements.failures.join("; ")}.`;
  const automatedSummary =
    `${overallScore}% ${scoreBand.replace("_", " ")}. ` +
    `${matchedCount} of ${evaluatedCount} evaluated requirements have direct evidence. ` +
    `${mandatorySummary} Confidence is ${confidenceLabel} (${confidenceScore}% profile coverage).`;

  const suggestedScreeningQuestions: string[] = [];
  for (const skill of match.missingSkills.slice(0, 3)) {
    suggestedScreeningQuestions.push(
      `Can you describe your hands-on experience with ${skill}?`
    );
  }
  for (const skill of match.partialSkillMatches.slice(0, 2)) {
    suggestedScreeningQuestions.push(
      `How have you used ${skill.requirement} directly, beyond the related ${skill.candidateSkill} experience shown?`
    );
  }
  if (
    match.experienceAnalysis.requiredMinimumYears > 0 &&
    match.experienceAnalysis.candidateYears === undefined
  ) {
    suggestedScreeningQuestions.push(
      `Could you clarify your relevant experience against the ${match.experienceAnalysis.requiredMinimumYears}-year minimum?`
    );
  } else if (!match.experienceAnalysis.matched) {
    suggestedScreeningQuestions.push(
      `Could you explain any additional relevant experience not represented in the resume?`
    );
  }
  for (const requirement of match.otherRequirementsAnalysis.filter(
    (item) => item.status !== "matched" && item.mandatory
  ).slice(0, 2)) {
    suggestedScreeningQuestions.push(
      `Can you confirm whether you meet this requirement: ${requirement.requirement}?`
    );
  }

  return {
    overallScore,
    scoreBand,
    categoryScores,
    automatedSummary,
    suggestedScreeningQuestions: suggestedScreeningQuestions.slice(0, 5),
    confidence: {
      score: confidenceScore,
      label: confidenceLabel,
      coverage,
    },
  };
};
