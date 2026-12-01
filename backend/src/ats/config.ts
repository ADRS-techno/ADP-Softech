export const ATS_CATEGORY_KEYS = [
  "technicalSkills",
  "relevantExperience",
  "requiredTechnologies",
  "responsibilities",
  "educationCertifications",
  "otherRequirements",
] as const;

export type ATSCategoryKey = (typeof ATS_CATEGORY_KEYS)[number];
export type ATSScoreBandKey =
  | "strong_match"
  | "good_match"
  | "moderate_match"
  | "low_match";

export interface ATSConfiguration {
  weights: Record<ATSCategoryKey, number>;
  scoreBands: {
    strongMatchMin: number;
    goodMatchMin: number;
    moderateMatchMin: number;
  };
}

export const DEFAULT_ATS_CONFIGURATION: ATSConfiguration = {
  weights: {
    technicalSkills: 35,
    relevantExperience: 20,
    requiredTechnologies: 15,
    responsibilities: 15,
    educationCertifications: 5,
    otherRequirements: 10,
  },
  scoreBands: {
    strongMatchMin: 85,
    goodMatchMin: 70,
    moderateMatchMin: 50,
  },
};

export const getScoreBand = (
  score: number,
  bands: ATSConfiguration["scoreBands"]
): ATSScoreBandKey => {
  if (score >= bands.strongMatchMin) return "strong_match";
  if (score >= bands.goodMatchMin) return "good_match";
  if (score >= bands.moderateMatchMin) return "moderate_match";
  return "low_match";
};

export const getScoreBandLabel = (band: ATSScoreBandKey): string =>
  ({
    strong_match: "Strong Match",
    good_match: "Good Match",
    moderate_match: "Moderate Match",
    low_match: "Low Match",
  })[band];
