export type ATSScoreBand =
  | "strong_match"
  | "good_match"
  | "moderate_match"
  | "low_match";

export type ATSProcessingStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed";

export type ATSConfiguration = {
  weights: {
    technicalSkills: number;
    relevantExperience: number;
    requiredTechnologies: number;
    responsibilities: number;
    educationCertifications: number;
    otherRequirements: number;
  };
  scoreBands: {
    strongMatchMin: number;
    goodMatchMin: number;
    moderateMatchMin: number;
  };
};

export type ATSAnalysis = {
  _id: string;
  runNumber?: number;
  analysisVersion?: number;
  application: string;
  candidate:
    | string
    | { _id?: string; fullName?: string; email?: string };
  job:
    | string
    | {
        _id?: string;
        jobId?: string;
        jobTitle?: string;
      };
  resumeVersion: number;
  jobVersion: string;
  overallScore?: number;
  scoreBand?: ATSScoreBand;
  categoryScores: Array<{
    category: string;
    name: string;
    weight: number;
    score: number;
    weightedScore: number;
    explanation: string;
  }>;
  requirementEvidence: Array<{
    category: string;
    requirement: string;
    status: "matched" | "partial" | "missing";
    mandatory: boolean;
    evidence: string[];
    explanation: string;
  }>;
  missingSkills: string[];
  mandatoryRequirements: {
    passed: boolean;
    total: number;
    failed: number;
    failures: string[];
  };
  suggestedScreeningQuestions: string[];
  automatedSummary?: string;
  processingStatus: ATSProcessingStatus;
  manualReviewRequired: boolean;
  failureReason?: string;
  confidence?: {
    score: number;
    label: "high" | "medium" | "low";
    coverage: string[];
  };
  recruiterNotes: Array<{
    recruiter: string | { name?: string };
    note: string;
    createdAt: string;
  }>;
  recruiterAssessment?: {
    recruiter: string | { name?: string };
    decision: "shortlist" | "review" | "reject";
    score?: number;
    reason: string;
    updatedAt: string;
  };
  createdAt: string;
};

export type ATSResultsFilters = {
  page: number;
  limit: number;
  jobId?: string;
  scoreBand?: ATSScoreBand;
  status?: ATSProcessingStatus;
  startDate?: string;
  endDate?: string;
};

export type ATSReportFilters = {
  page?: number;
  limit?: number;
  startDate?: string;
  endDate?: string;
  recruiterId?: string;
  clientId?: string;
  jobId?: string;
};

export type ATSReportPagination = {
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type ATSDistributionReport = {
  total: number;
  averageScore: number | null;
  strongMatch: number;
  goodMatch: number;
  moderateMatch: number;
  lowMatch: number;
  scoreBands: ATSConfiguration["scoreBands"];
};

export type ATSJobReport = {
  jobId: string;
  jobTitle: string;
  job: string;
  applications: number;
  averageScore: number;
  strongMatch: number;
  goodMatch: number;
  moderateMatch: number;
  lowMatch: number;
};

export type ATSJobReportResponse = {
  rows: ATSJobReport[];
  pagination: ATSReportPagination;
  scoreBands: ATSConfiguration["scoreBands"];
};

export type ATSSkillReportRow = {
  skill: string;
  applicationCount: number;
};

export type ATSSkillsReport = {
  matchedSkills: ATSSkillReportRow[];
  partialSkills: ATSSkillReportRow[];
  missingSkills: ATSSkillReportRow[];
  pagination: {
    page: number;
    limit: number;
    matchedSkillsTotal: number;
    partialSkillsTotal: number;
    missingSkillsTotal: number;
  };
};

export type ATSRecruiterReportRow = {
  recruiterId: string;
  recruiterName: string;
  jobs: number;
  applications: number;
  averageScore: number;
};

export type ATSRecruiterReportResponse = {
  rows: ATSRecruiterReportRow[];
  pagination: ATSReportPagination;
  scoreBands: ATSConfiguration["scoreBands"];
};

export type ATSCandidateReport = {
  candidate: { _id?: string; fullName?: string; email?: string } | null;
  analyses: Array<
    Omit<ATSAnalysis, "application" | "job"> & {
      application:
        | string
        | { applicationId?: string; appliedAt?: string };
      job: string | { jobId?: string; jobTitle?: string };
    }
  >;
  pagination: ATSReportPagination;
};

export type ClientSubmissionStatus =
  | "submitted"
  | "in_review"
  | "feedback_received"
  | "client_approved"
  | "client_rejected";

export type ClientSubmission = {
  _id: string;
  application: string;
  candidate: string | { fullName?: string };
  job: string | { jobId?: string; jobTitle?: string };
  client: string | { companyName?: string };
  resume: string | { originalFileName?: string; version?: number };
  resumeVersion: number;
  recruiter: string | { name?: string; email?: string };
  submittedAt: string;
  status: ClientSubmissionStatus;
  feedback?: string;
  statusHistory: Array<{
    status: ClientSubmissionStatus;
    feedback?: string;
    changedBy: string | { name?: string };
    changedAt: string;
  }>;
};

export type ClientSubmissionPage = {
  submissions: ClientSubmission[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
};
