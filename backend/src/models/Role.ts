import mongoose, { Schema, Document } from "mongoose";

// Available permissions in the system
export const AVAILABLE_PERMISSIONS = [
  "users.view",
  "users.create",
  "users.edit",
  "users.deactivate",
  "jobs.view",
  "jobs.create",
  "jobs.edit",
  "jobs.delete",
  "candidates.view",
  "candidates.create",
  "candidates.edit",
  "applications.view",
  "applications.edit",
  "applications.change_status",
  "inquiries.view",
  "inquiries.edit",
  "reports.view",
  "reports.export",
  "settings.manage",
  "website_content.manage",
  "audit_logs.view",
  "roles.manage",
] as const;

export type Permission = (typeof AVAILABLE_PERMISSIONS)[number];

// Role interface
export interface IRole extends Document {
  name: string;
  description: string;
  permissions: Permission[];
  isSystemRole: boolean;
  createdAt: Date;
  updatedAt: Date;
}

// Role schema
const roleSchema = new Schema<IRole>(
  {
    name: {
      type: String,
      required: true,
      unique: true,
      trim: true,
    },

    description: {
      type: String,
      default: "",
      trim: true,
    },

    permissions: {
      type: [String],
      enum: AVAILABLE_PERMISSIONS,
      default: [],
    },

    isSystemRole: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

// Role model
const Role = mongoose.model<IRole>("Role", roleSchema);

export default Role;