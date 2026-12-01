import mongoose, { Schema, Document } from "mongoose";

export interface IResume extends Document {
  candidate: mongoose.Types.ObjectId;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  storageKey: string;
  checksum?: string;
  version: number;
  uploadedAt: Date;
}

const resumeSchema = new Schema<IResume>(
  {
    candidate: {
      type: Schema.Types.ObjectId,
      ref: "Candidate",
      required: true,
      index: true,
    },

    originalFileName: {
      type: String,
      required: true,
      trim: true,
    },

    mimeType: {
      type: String,
      required: true,
      trim: true,
    },

    fileSize: {
      type: Number,
      required: true,
      min: 1,
    },

    storageKey: {
      type: String,
      required: true,
      trim: true,
      select: false,
    },

    checksum: {
      type: String,
      match: /^[a-f0-9]{64}$/,
      select: false,
    },

    version: {
      type: Number,
      required: true,
      min: 1,
      default: 1,
    },

    uploadedAt: {
      type: Date,
      default: Date.now,
    },
  },
  { timestamps: true }
);

// Each candidate can have multiple resume versions,
// but the same version number cannot be duplicated.
resumeSchema.index(
  { candidate: 1, version: 1 },
  { unique: true }
);
resumeSchema.index(
  { candidate: 1, checksum: 1 },
  { unique: true, partialFilterExpression: { checksum: { $type: "string" } } }
);
resumeSchema.index({ checksum: 1 });

export default mongoose.model<IResume>("Resume", resumeSchema);
