import mongoose, { Schema, Document } from "mongoose";

export type AuditAction =
  | "CREATE"
  | "UPDATE"
  | "DELETE"
  | "LOGIN"
  | "LOGOUT"
  | "STATUS_CHANGE"
  | "UPLOAD"
  | "DOWNLOAD"
  | "CONVERT"
  | "BULK_PARSE"
  | "GOOGLE_SHEETS_IMPORT";

export type AuditModule =
  | "AUTH"
  | "USER"
  | "ROLE"
  | "CLIENT"
  | "JOB"
  | "JOB_DESCRIPTION"
  | "CANDIDATE"
  | "APPLICATION"
  | "RESUME"
  | "SETTINGS"
  | "WEBSITE_CONTENT"
  | "REPORTS"
  | "ATS"
  | "INQUIRY"
  | "OTHER";

export interface IAuditLog extends Document {
  user?: mongoose.Types.ObjectId;
  userName?: string;
  userEmail?: string;
  action: AuditAction;
  module: AuditModule;
  description: string;
  entityId?: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

const auditLogSchema = new Schema<IAuditLog>(
  {
    user: {
      type: Schema.Types.ObjectId,
      ref: "User",
    },

    userName: {
      type: String,
      trim: true,
    },

    userEmail: {
      type: String,
      trim: true,
      lowercase: true,
    },

    action: {
      type: String,
      required: true,
      enum: [
        "CREATE",
        "UPDATE",
        "DELETE",
        "LOGIN",
        "LOGOUT",
        "STATUS_CHANGE",
        "UPLOAD",
        "DOWNLOAD",
      ],
    },

    module: {
      type: String,
      required: true,
      enum: [
        "AUTH",
        "USER",
        "ROLE",
        "CLIENT",
        "JOB",
        "CANDIDATE",
        "APPLICATION",
        "RESUME",
        "SETTINGS",
        "WEBSITE_CONTENT",
        "REPORTS",
        "ATS",
        "INQUIRY",
        "OTHER",
      ],
    },

    description: {
      type: String,
      required: true,
      trim: true,
      maxlength: 500,
    },

    entityId: {
      type: String,
      trim: true,
    },

    ipAddress: {
      type: String,
      trim: true,
    },

    userAgent: {
      type: String,
      trim: true,
    },

    metadata: {
      type: Schema.Types.Mixed,
    },
  },
  {
    timestamps: true,
  }
);

// Faster audit log queries
auditLogSchema.index({ createdAt: -1 });
auditLogSchema.index({ user: 1, createdAt: -1 });
auditLogSchema.index({ module: 1, createdAt: -1 });
auditLogSchema.index({ action: 1, createdAt: -1 });

const AuditLog = mongoose.model<IAuditLog>("AuditLog", auditLogSchema);

export default AuditLog;