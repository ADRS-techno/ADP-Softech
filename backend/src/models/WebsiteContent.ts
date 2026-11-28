
import mongoose, { Schema, Document } from "mongoose";

// Website Page Status
export type WebsitePageStatus = "draft" | "published" | "archived";

// Website Content Interface
export interface IWebsiteContent extends Document {
  pageName: string;
  slug: string;
  title: string;
  content: string;
  metaTitle?: string;
  metaDescription?: string;
  status: WebsitePageStatus;
  createdAt: Date;
  updatedAt: Date;
}

// Website Content Schema
const websiteContentSchema = new Schema<IWebsiteContent>(
  {
    pageName: {
      type: String,
      required: true,
      trim: true,
    },

    slug: {
      type: String,
      required: true,
      unique: true,
      trim: true,
      lowercase: true,
    },

    title: {
      type: String,
      required: true,
      trim: true,
    },

    content: {
      type: String,
      required: true,
    },

    metaTitle: {
      type: String,
      trim: true,
    },

    metaDescription: {
      type: String,
      trim: true,
    },

    status: {
      type: String,
      enum: ["draft", "published", "archived"],
      default: "draft",
    },
  },
  {
    timestamps: true,
  }
);

// Website Content Model
const WebsiteContent = mongoose.model<IWebsiteContent>(
  "WebsiteContent",
  websiteContentSchema
);

export default WebsiteContent;
