import mongoose, { Schema, type Document, Types } from "mongoose";
import {
  JOB_DESCRIPTION_FILE_FORMATS,
  JOB_DESCRIPTION_PARSING_STATUSES,
  JOB_DESCRIPTION_SOURCES,
  type JobDescriptionFileFormat,
  type JobDescriptionParsingStatus,
  type JobDescriptionSource,
} from "../constants/jobDescription";
import { v4 as uuidv4 } from "uuid";

export interface IJobDescriptionFile {
  storageKey: string;
  originalFileName?: string | null;
  mimeType?: string | null;
  fileSize?: number | null;
  format?: JobDescriptionFileFormat | null;
}

export interface IJobDescription extends Document {
  jobTitle?: string | null;
  jobCode?: string | null;
  department?: string | null;
  employmentType?: string | null;
  experienceMin?: number | null;
  experienceMax?: number | null;
  location?: string | null;
  salaryMin?: number | null;
  salaryMax?: number | null;
  currency?: string | null;
  skills: string[];
  education?: string | null;
  responsibilities?: string | null;
  requirements?: string | null;
  description?: string | null;
  companyName?: string | null;
  numberOfOpenings?: number | null;
  benefits?: string | null;
  source: JobDescriptionSource;
  parsingStatus: JobDescriptionParsingStatus;
  rawJdText: string;
  rawJdFile?: IJobDescriptionFile | null;
  createdBy: Types.ObjectId;
  updatedBy: Types.ObjectId;
  createdAt: Date;
  updatedAt: Date;
  batchId?: string;
}

const toOptionalNumber = (value: unknown): number | undefined => {
  if (value === null || value === undefined) return undefined;
  if (typeof value === "string" && value.trim() === "") return undefined;
  return value as number;
};

const toOptionalJobCode = (value: unknown): string | undefined => {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== "string") return value as string;

  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed;
};

const toUppercaseCurrency = (value: unknown): string | undefined => {
  if (value === null || value === undefined) return undefined;
  if (typeof value !== "string") return value as string;

  const trimmed = value.trim();
  return trimmed === "" ? undefined : trimmed.toUpperCase();
};

const normalizeSkills = (value: unknown): string[] => {
  if (value === null || value === undefined || value === "") return [];

  const list = Array.isArray(value) ? value : [value];

  return [
    ...new Set(
      list
        .filter((skill): skill is string => typeof skill === "string")
        .map((skill) => skill.trim())
        .filter(Boolean)
    ),
  ];
};

const validateExperienceRange = function (
  this: IJobDescription,
  value: number | null | undefined
): boolean {
  if (value === null || value === undefined) return true;
  if (this.experienceMin === null || this.experienceMin === undefined) {
    return true;
  }
  return value >= this.experienceMin;
};

const validateSalaryRange = function (
  this: IJobDescription,
  value: number | null | undefined
): boolean {
  if (value === null || value === undefined) return true;
  if (this.salaryMin === null || this.salaryMin === undefined) return true;
  return value >= this.salaryMin;
};

const jobDescriptionFileSchema = new Schema<IJobDescriptionFile>(
  {
    storageKey: {
      type: String,
      required: true,
      trim: true,
      maxlength: 1000,
    },
    originalFileName: {
      type: String,
      trim: true,
      maxlength: 255,
    },
    mimeType: {
      type: String,
      trim: true,
      maxlength: 150,
    },
    fileSize: {
      type: Number,
      min: 1,
      set: toOptionalNumber,
    },
    format: {
      type: String,
      enum: JOB_DESCRIPTION_FILE_FORMATS,
    },
  },
  { _id: false }
);

const jobDescriptionSchema = new Schema<IJobDescription>(
  {
    jobTitle: {
      type: String,
      trim: true,
      maxlength: 300,
    },

    jobCode: {
      type: String,
      trim: true,
      maxlength: 100,
      set: toOptionalJobCode,
    },

    department: {
      type: String,
      trim: true,
      maxlength: 200,
    },

    // Kept as free-form text so the value extracted by AI is preserved instead
    // of being rejected by a narrower enum. It can be normalised when the JD is
    // converted into a Job record.
    employmentType: {
      type: String,
      trim: true,
      maxlength: 100,
    },

    experienceMin: {
      type: Number,
      min: 0,
      set: toOptionalNumber,
    },

    experienceMax: {
      type: Number,
      min: 0,
      set: toOptionalNumber,
      validate: {
        validator: validateExperienceRange,
        message:
          "experienceMax must be greater than or equal to experienceMin",
      },
    },

    location: {
      type: String,
      trim: true,
      maxlength: 300,
    },

    salaryMin: {
      type: Number,
      min: 0,
      set: toOptionalNumber,
    },

    salaryMax: {
      type: Number,
      min: 0,
      set: toOptionalNumber,
      validate: {
        validator: validateSalaryRange,
        message: "salaryMax must be greater than or equal to salaryMin",
      },
    },

    currency: {
      type: String,
      trim: true,
      maxlength: 10,
      set: toUppercaseCurrency,
    },

    skills: {
      type: [
        {
          type: String,
          trim: true,
          maxlength: 100,
        },
      ],
      default: [],
      set: normalizeSkills,
    },

    education: {
      type: String,
      trim: true,
      maxlength: 2000,
    },

    responsibilities: {
      type: String,
      trim: true,
      maxlength: 50000,
    },

    requirements: {
      type: String,
      trim: true,
      maxlength: 50000,
    },

    description: {
      type: String,
      trim: true,
      maxlength: 200000,
    },

    companyName: {
      type: String,
      trim: true,
      maxlength: 300,
    },

    numberOfOpenings: {
      type: Number,
      min: 1,
      set: toOptionalNumber,
      validate: {
        validator: (value: number | null | undefined) =>
          value === null || value === undefined || Number.isInteger(value),
        message: "numberOfOpenings must be an integer",
      },
    },

    benefits: {
      type: String,
      trim: true,
      maxlength: 50000,
    },

    source: {
      type: String,
      enum: JOB_DESCRIPTION_SOURCES,
      default: "manual",
      required: true,
    },

    parsingStatus: {
      type: String,
      enum: JOB_DESCRIPTION_PARSING_STATUSES,
      default: "pending",
      required: true,
    },

    // Raw text is the immutable source of truth for an AI parsed JD. It is
    // stored exactly as received so extracted values can always be audited.
    rawJdText: {
      type: String,
      required: true,
      maxlength: 1000000,
      validate: {
        validator: (value: string) =>
          typeof value === "string" && value.trim().length > 0,
        message: "Raw JD text cannot be empty",
      },
    },

    rawJdFile: {
      type: jobDescriptionFileSchema,
      default: undefined,
    },
  },
  { timestamps: true }
);

// A job code is optional. Sparse avoids conflicts for documents without one.
jobDescriptionSchema.index({ jobCode: 1 }, { unique: true, sparse: true });
jobDescriptionSchema.index({ parsingStatus: 1, createdAt: -1 });
jobDescriptionSchema.index({ source: 1, createdAt: -1 });
jobDescriptionSchema.index({ batchId: 1 }, { sparse: true });

const JobDescription = mongoose.model<IJobDescription>(
  "JobDescription",
  jobDescriptionSchema
);

export default JobDescription;
