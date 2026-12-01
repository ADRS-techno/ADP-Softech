import mongoose, { Schema, Document } from "mongoose";

export type EmployerInquiryWorkMode = "remote" | "hybrid" | "onsite";
export type EmployerInquiryEngagementType =
  | "permanent"
  | "contract"
  | "contract_to_hire"
  | "dedicated_team";

export interface IEmployerInquiry extends Document {
  companyName: string;
  contactPerson: string;
  email: string;
  phone?: string;
  jobTitle: string;
  skills: string;
  experience?: string;
  positions: number;
  workMode: EmployerInquiryWorkMode;
  location: string;
  engagementType: EmployerInquiryEngagementType;
  timeline?: string;
  message?: string;
  status: "new" | "in_review" | "converted_to_jd";
  createdAt: Date;
  updatedAt: Date;
}

const employerInquirySchema = new Schema<IEmployerInquiry>(
  {
    companyName: { type: String, required: true, trim: true, maxlength: 150 },
    contactPerson: { type: String, required: true, trim: true, maxlength: 150 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    phone: { type: String, trim: true, maxlength: 40 },
    jobTitle: { type: String, required: true, trim: true, maxlength: 200 },
    skills: { type: String, required: true, trim: true, maxlength: 3000 },
    experience: { type: String, trim: true, maxlength: 100 },
    positions: { type: Number, required: true, min: 1, max: 10000 },
    workMode: {
      type: String,
      required: true,
      enum: ["remote", "hybrid", "onsite"],
    },
    location: { type: String, required: true, trim: true, maxlength: 150 },
    engagementType: {
      type: String,
      required: true,
      enum: ["permanent", "contract", "contract_to_hire", "dedicated_team"],
    },
    timeline: { type: String, trim: true, maxlength: 100 },
    message: { type: String, trim: true, maxlength: 3000 },
    status: {
      type: String,
      required: true,
      enum: ["new", "in_review", "converted_to_jd"],
      default: "new",
    },
  },
  { timestamps: true }
);

employerInquirySchema.index({ status: 1, createdAt: -1 });

export default mongoose.model<IEmployerInquiry>(
  "EmployerInquiry",
  employerInquirySchema
);
