import mongoose, { Schema, type Document, type Types } from "mongoose";
import type {
  ATSCategoryKey,
  ATSConfiguration,
  ATSScoreBandKey,
} from "../ats/config";
import type { JobSnapshot } from "../ats/jobParser";
import type { SkillEvidenceSource } from "../ats/skills";

export type ATSProcessingStatus =
  | "pending"
  | "processing"
  | "completed"
  | "failed";
export type ATSRequirementStatus = "matched" | "partial" | "missing";

export interface IATSCategoryScore {
  category: ATSCategoryKey;
  name: string;
  weight: number;
  score: number;
  weightedScore: number;
  explanation: string;
}

export interface IATSRequirementEvidence {
  category: string;
  requirement: string;
  status: ATSRequirementStatus;
  mandatory: boolean;
  evidence: string[];
  evidenceSource?: SkillEvidenceSource;
  explanation: string;
}

export interface IATSAnalysis extends Document {
  candidate: Types.ObjectId;
  initiatedBy: Types.ObjectId;
  application: Types.ObjectId;
  job: Types.ObjectId;
  jdVersion?: Types.ObjectId;
  resume: Types.ObjectId;
  resumeVersion: number;
  jobVersion: string;
  jobSnapshot: JobSnapshot;
  analysisFingerprint: string;
  runNumber: number;
  analysisVersion: number;
  analysisConfiguration: ATSConfiguration;
  candidateExperience?: number;
  candidateRelevantExperience?: number;
  overallScore?: number;
  scoreBand?: ATSScoreBandKey;
  categoryScores: IATSCategoryScore[];
  categoryWeights: Record<ATSCategoryKey, number>;
  matchedSkills: unknown[];
  partialSkillMatches: unknown[];
  missingSkills: string[];
  technologiesAnalysis: unknown[];
  experienceAnalysis?: Record<string, unknown>;
  educationAnalysis?: Record<string, unknown>;
  certificationsAnalysis: unknown[];
  responsibilitiesAnalysis: unknown[];
  otherRequirementsAnalysis: unknown[];
  requirementEvidence: IATSRequirementEvidence[];
  mandatoryRequirements: {
    passed: boolean;
    total: number;
    failed: number;
    failures: string[];
  };
  extractedProfile?: Record<string, unknown>;
  automatedSummary?: string;
  suggestedScreeningQuestions: string[];
  confidence?: {
    score: number;
    label: "high" | "medium" | "low";
    coverage: string[];
  };
  processingStatus: ATSProcessingStatus;
  manualReviewRequired: boolean;
  processingLease?: string;
  failureReason?: string;
  processingAttempts: Array<{
    startedAt: Date;
    completedAt?: Date;
    status: "processing" | "completed" | "failed";
    failureReason?: string;
  }>;
  recruiterNotes: Array<{
    recruiter: Types.ObjectId;
    note: string;
    createdAt: Date;
  }>;
  recruiterAssessment?: {
    recruiter: Types.ObjectId;
    decision: "shortlist" | "review" | "reject";
    score?: number;
    reason: string;
    updatedAt: Date;
  };
  createdAt: Date;
  updatedAt: Date;
}

const categoryScoreSchema = new Schema<IATSCategoryScore>(
  {
    category: { type: String, required: true },
    name: { type: String, required: true },
    weight: { type: Number, required: true, min: 0, max: 100 },
    score: { type: Number, required: true, min: 0, max: 100 },
    weightedScore: { type: Number, required: true, min: 0, max: 100 },
    explanation: { type: String, required: true, maxlength: 1000 },
  },
  { _id: false }
);

const requirementEvidenceSchema = new Schema<IATSRequirementEvidence>(
  {
    category: { type: String, required: true, maxlength: 80 },
    requirement: { type: String, required: true, maxlength: 500 },
    status: {
      type: String,
      enum: ["matched", "partial", "missing"],
      required: true,
    },
    mandatory: { type: Boolean, required: true },
    evidence: { type: [String], default: [] },
    evidenceSource: {
      type: String,
      enum: [
        "skills_list",
        "work_experience",
        "projects",
        "certifications",
        "education",
        "general",
      ],
    },
    explanation: { type: String, required: true, maxlength: 1000 },
  },
  { _id: false }
);

const atsAnalysisSchema = new Schema<IATSAnalysis>(
  {
    candidate: {
      type: Schema.Types.ObjectId,
      ref: "Candidate",
      required: true,
      index: true,
    },
    initiatedBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      required: true,
    },
    application: {
      type: Schema.Types.ObjectId,
      ref: "Application",
      required: true,
    },
    job: { type: Schema.Types.ObjectId, ref: "Job", required: true },
    jdVersion: { type: Schema.Types.ObjectId, ref: "JobVersion" },
    resume: { type: Schema.Types.ObjectId, ref: "Resume", required: true },
    resumeVersion: { type: Number, required: true, min: 1 },
    jobVersion: { type: String, required: true },
    jobSnapshot: { type: Schema.Types.Mixed, required: true },
    analysisFingerprint: { type: String, required: true },
    runNumber: { type: Number, required: true, min: 1 },
    analysisVersion: { type: Number, required: true, default: 1 },
    analysisConfiguration: { type: Schema.Types.Mixed, required: true },
    candidateExperience: { type: Number, min: 0 },
    candidateRelevantExperience: { type: Number, min: 0 },
    overallScore: { type: Number, min: 0, max: 100 },
    scoreBand: {
      type: String,
      enum: ["strong_match", "good_match", "moderate_match", "low_match"],
    },
    categoryScores: { type: [categoryScoreSchema], default: [] },
    categoryWeights: { type: Schema.Types.Mixed, required: true },
    matchedSkills: { type: [Schema.Types.Mixed], default: [] },
    partialSkillMatches: { type: [Schema.Types.Mixed], default: [] },
    missingSkills: { type: [String], default: [] },
    technologiesAnalysis: { type: [Schema.Types.Mixed], default: [] },
    experienceAnalysis: { type: Schema.Types.Mixed },
    educationAnalysis: { type: Schema.Types.Mixed },
    certificationsAnalysis: { type: [Schema.Types.Mixed], default: [] },
    responsibilitiesAnalysis: { type: [Schema.Types.Mixed], default: [] },
    otherRequirementsAnalysis: { type: [Schema.Types.Mixed], default: [] },
    requirementEvidence: { type: [requirementEvidenceSchema], default: [] },
    mandatoryRequirements: {
      passed: { type: Boolean },
      total: { type: Number, min: 0 },
      failed: { type: Number, min: 0 },
      failures: { type: [String], default: [] },
    },
    extractedProfile: { type: Schema.Types.Mixed },
    automatedSummary: { type: String, maxlength: 2000 },
    suggestedScreeningQuestions: { type: [String], default: [] },
    confidence: {
      score: { type: Number, min: 0, max: 100 },
      label: { type: String, enum: ["high", "medium", "low"] },
      coverage: { type: [String], default: [] },
    },
    processingStatus: {
      type: String,
      enum: ["pending", "processing", "completed", "failed"],
      required: true,
      default: "pending",
      index: true,
    },
    manualReviewRequired: {
      type: Boolean,
      required: true,
      default: false,
    },
    processingLease: {
      type: String,
      select: false,
    },
    failureReason: { type: String, maxlength: 500 },
    processingAttempts: [
      {
        startedAt: { type: Date, required: true },
        completedAt: { type: Date },
        status: {
          type: String,
          enum: ["processing", "completed", "failed"],
          required: true,
        },
        failureReason: { type: String, maxlength: 500 },
      },
    ],
    recruiterNotes: [
      {
        recruiter: {
          type: Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        note: { type: String, required: true, maxlength: 2000 },
        createdAt: { type: Date, required: true, default: Date.now },
      },
    ],
    recruiterAssessment: {
      recruiter: { type: Schema.Types.ObjectId, ref: "User" },
      decision: {
        type: String,
        enum: ["shortlist", "review", "reject"],
      },
      score: { type: Number, min: 0, max: 100 },
      reason: { type: String, maxlength: 2000 },
      updatedAt: { type: Date },
    },
  },
  { timestamps: true }
);

atsAnalysisSchema.index(
  { application: 1, analysisFingerprint: 1, runNumber: 1 },
  { unique: true }
);
atsAnalysisSchema.index({ application: 1, createdAt: -1 });
atsAnalysisSchema.index({ jdVersion: 1, createdAt: -1 });
atsAnalysisSchema.index({ job: 1, processingStatus: 1, createdAt: -1 });
atsAnalysisSchema.index({ processingStatus: 1, createdAt: -1 });

export default mongoose.model<IATSAnalysis>("ATSAnalysis", atsAnalysisSchema);
