import mongoose, { Schema, type Document, type Types } from "mongoose";
import type { EmploymentType, IJob, WorkMode } from "./Job";

export interface JobVersionSnapshot {
  jobId: string;
  jobTitle: string;
  client: string;
  publicJD?: string;
  minExperience: number;
  maxExperience: number;
  mandatorySkills: string[];
  preferredSkills: string[];
  responsibilities?: string;
  education?: string;
  location: string;
  workMode: WorkMode;
  workTimings?: string;
  timeZone?: string;
  engagementType: EmploymentType;
  budget?: string;
  showBudgetPublicly: boolean;
  eligibility?: string;
  positions: number;
  deadline?: Date;
  recruiterOwner?: string;
}

export interface IJobVersion extends Document {
  job: Types.ObjectId;
  version: number;
  snapshot: JobVersionSnapshot;
  originalJDFile?: string;
  originalJDFileName?: string;
  originalJDMimeType?: string;
  originalJDFileSize?: number;
  originalJDFormat?: "pdf" | "doc" | "docx";
  createdBy?: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
}

const jobVersionSchema = new Schema<IJobVersion>(
  {
    job: {
      type: Schema.Types.ObjectId,
      ref: "Job",
      required: true,
      immutable: true,
    },
    version: {
      type: Number,
      required: true,
      min: 1,
      immutable: true,
    },
    snapshot: {
      type: Schema.Types.Mixed,
      required: true,
      immutable: true,
    },
    originalJDFile: {
      type: String,
      select: false,
      immutable: true,
    },
    originalJDFileName: {
      type: String,
      maxlength: 255,
      immutable: true,
    },
    originalJDMimeType: {
      type: String,
      immutable: true,
    },
    originalJDFileSize: {
      type: Number,
      min: 1,
      immutable: true,
    },
    originalJDFormat: {
      type: String,
      enum: ["pdf", "doc", "docx"],
      immutable: true,
    },
    createdBy: {
      type: Schema.Types.ObjectId,
      ref: "User",
      immutable: true,
    },
  },
  { timestamps: true }
);

jobVersionSchema.index({ job: 1, version: 1 }, { unique: true });
jobVersionSchema.index({ job: 1, createdAt: -1 });

export const createJobVersionSnapshot = (
  job: IJob
): JobVersionSnapshot => ({
  jobId: job.jobId,
  jobTitle: job.jobTitle,
  client: job.client.toString(),
  publicJD: job.publicJD,
  minExperience: job.minExperience,
  maxExperience: job.maxExperience,
  mandatorySkills: [...job.mandatorySkills],
  preferredSkills: [...job.preferredSkills],
  responsibilities: job.responsibilities,
  education: job.education,
  location: job.location,
  workMode: job.workMode,
  workTimings: job.workTimings,
  timeZone: job.timeZone,
  engagementType: job.engagementType,
  budget: job.budget,
  showBudgetPublicly: job.showBudgetPublicly,
  eligibility: job.eligibility,
  positions: job.positions,
  deadline: job.deadline,
  recruiterOwner: job.recruiterOwner?.toString(),
});

export default mongoose.model<IJobVersion>("JobVersion", jobVersionSchema);
