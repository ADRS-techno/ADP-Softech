import mongoose, { Schema, Document } from "mongoose";
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
} from "../constants/applicationStatus";

export type { ApplicationStatus } from "../constants/applicationStatus";

export interface IApplication extends Document {
  applicationId: string;
  candidate: mongoose.Types.ObjectId;
  job: mongoose.Types.ObjectId;
  jdVersion?: mongoose.Types.ObjectId;
  jdVersionNumber?: number;
  resume?: mongoose.Types.ObjectId;
  resumeVersion?: number;
  submissionHistory: Array<{
    resume?: mongoose.Types.ObjectId;
    resumeVersion?: number;
    submittedAt: Date;
  }>;
  tags: string[];
  status: ApplicationStatus;
  appliedAt: Date;
}

const applicationSchema = new Schema<IApplication>(
  {
    applicationId: {
      type: String,
      unique: true,
      required: true,
    },

    candidate: {
      type: Schema.Types.ObjectId,
      ref: "Candidate",
      required: true,
    },

    job: {
      type: Schema.Types.ObjectId,
      ref: "Job",
      required: true,
    },

    jdVersion: {
      type: Schema.Types.ObjectId,
      ref: "JobVersion",
    },

    jdVersionNumber: {
      type: Number,
      min: 1,
    },

    resume: {
      type: Schema.Types.ObjectId,
      ref: "Resume",
    },

    resumeVersion: {
      type: Number,
      min: 1,
    },

    submissionHistory: {
      type: [
        new Schema(
          {
            resume: { type: Schema.Types.ObjectId, ref: "Resume" },
            resumeVersion: { type: Number, min: 1 },
            submittedAt: { type: Date, required: true },
          },
          { _id: false }
        ),
      ],
      default: [],
    },

    tags: {
      type: [String],
      trim: true,
      default: [],
      validate: {
        validator: (tags: string[]) =>
          tags.length <= 20 &&
          new Set(tags.map((tag) => tag.toLowerCase())).size === tags.length,
        message: "Application tags must be unique and contain at most 20 items",
      },
    },

    status: {
      type: String,
      enum: APPLICATION_STATUSES,
      default: "new_application",
      required: true,
    },

    appliedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Prevent duplicate applications for the same candidate and job
applicationSchema.index(
  { candidate: 1, job: 1 },
  { unique: true }
);

export default mongoose.model<IApplication>("Application", applicationSchema);