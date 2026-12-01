import mongoose, { Schema, type Document, type Types } from "mongoose";

export const CLIENT_SUBMISSION_STATUSES = [
  "submitted",
  "in_review",
  "feedback_received",
  "client_approved",
  "client_rejected",
] as const;

export type ClientSubmissionStatus =
  (typeof CLIENT_SUBMISSION_STATUSES)[number];

export interface IClientSubmission extends Document {
  application: Types.ObjectId;
  candidate: Types.ObjectId;
  job: Types.ObjectId;
  client: Types.ObjectId;
  resume: Types.ObjectId;
  resumeVersion: number;
  recruiter: Types.ObjectId;
  submittedAt: Date;
  status: ClientSubmissionStatus;
  feedback?: string;
  statusHistory: Array<{
    status: ClientSubmissionStatus;
    feedback?: string;
    changedBy: Types.ObjectId;
    changedAt: Date;
  }>;
  createdAt: Date;
  updatedAt: Date;
}

const clientSubmissionSchema = new Schema<IClientSubmission>(
  {
    application: {
      type: Schema.Types.ObjectId,
      ref: "Application",
      required: true,
    },
    candidate: {
      type: Schema.Types.ObjectId,
      ref: "Candidate",
      required: true,
    },
    job: { type: Schema.Types.ObjectId, ref: "Job", required: true },
    client: { type: Schema.Types.ObjectId, ref: "Client", required: true },
    resume: { type: Schema.Types.ObjectId, ref: "Resume", required: true },
    resumeVersion: { type: Number, required: true, min: 1 },
    recruiter: { type: Schema.Types.ObjectId, ref: "User", required: true },
    submittedAt: { type: Date, required: true, default: Date.now },
    status: {
      type: String,
      enum: CLIENT_SUBMISSION_STATUSES,
      required: true,
      default: "submitted",
    },
    feedback: { type: String, trim: true, maxlength: 2000 },
    statusHistory: [
      {
        status: {
          type: String,
          enum: CLIENT_SUBMISSION_STATUSES,
          required: true,
        },
        feedback: { type: String, trim: true, maxlength: 2000 },
        changedBy: {
          type: Schema.Types.ObjectId,
          ref: "User",
          required: true,
        },
        changedAt: { type: Date, required: true, default: Date.now },
      },
    ],
  },
  { timestamps: true }
);

clientSubmissionSchema.index(
  { application: 1, resumeVersion: 1 },
  { unique: true }
);
clientSubmissionSchema.index({ client: 1, submittedAt: -1 });
clientSubmissionSchema.index({ job: 1, submittedAt: -1 });

export default mongoose.model<IClientSubmission>(
  "ClientSubmission",
  clientSubmissionSchema
);
