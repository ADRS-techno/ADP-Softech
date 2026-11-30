
import mongoose, { Schema, Document } from "mongoose";

export interface ISystemSetting extends Document {
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  timezone: string;
  dateFormat: string;
  applicationName: string;
  maintenanceMode: boolean;
}

const systemSettingSchema = new Schema<ISystemSetting>(
  {
    companyName: {
      type: String,
      required: true,
      trim: true,
    },

    companyEmail: {
      type: String,
      required: true,
      trim: true,
      lowercase: true,
    },

    companyPhone: {
      type: String,
      trim: true,
      default: "",
    },

    timezone: {
      type: String,
      required: true,
      default: "Asia/Kolkata",
    },

    dateFormat: {
      type: String,
      required: true,
      default: "DD-MM-YYYY",
    },

    applicationName: {
      type: String,
      required: true,
      default: "ADP Softech ATS",
    },

    maintenanceMode: {
      type: Boolean,
      default: false,
    },
  },
  {
    timestamps: true,
  }
);

const SystemSetting = mongoose.model<ISystemSetting>(
  "SystemSetting",
  systemSettingSchema
);

export default SystemSetting;
