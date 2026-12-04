import mongoose, { Schema, Document } from "mongoose";

export interface IContactInquiry extends Document {
  name: string;
  email: string;
  message: string;
  status: "new" | "in_review" | "resolved";
  createdAt: Date;
  updatedAt: Date;
}

const contactInquirySchema = new Schema<IContactInquiry>(
  {
    name: { type: String, required: true, trim: true, maxlength: 150 },
    email: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
      maxlength: 254,
    },
    message: { type: String, required: true, trim: true, maxlength: 3000 },
    status: {
      type: String,
      required: true,
      enum: ["new", "in_review", "resolved"],
      default: "new",
    },
  },
  { timestamps: true },
);

contactInquirySchema.index({ status: 1, createdAt: -1 });

export default mongoose.model<IContactInquiry>(
  "ContactInquiry",
  contactInquirySchema,
);
