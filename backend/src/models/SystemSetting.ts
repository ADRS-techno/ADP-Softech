
import mongoose, { Schema, Document } from "mongoose";
import {
  DEFAULT_ATS_CONFIGURATION,
  type ATSConfiguration,
} from "../ats/config";

export interface ISystemSetting extends Document {
  singletonKey: "global";
  companyName: string;
  companyEmail: string;
  companyPhone: string;
  timezone: string;
  dateFormat: string;
  applicationName: string;
  maintenanceMode: boolean;
  notificationSettings: {
    candidateAcknowledgementEnabled: boolean;
    internalNotificationEnabled: boolean;
    internalRecipients: string[];
  };
  atsConfiguration: ATSConfiguration;
}

const notificationSettingsSchema = new Schema(
  {
    candidateAcknowledgementEnabled: { type: Boolean, default: false },
    internalNotificationEnabled: { type: Boolean, default: false },
    internalRecipients: {
      type: [{ type: String, trim: true, lowercase: true }],
      default: [],
    },
  },
  { _id: false },
);

const atsConfigurationSchema = new Schema(
  {
    weights: {
      technicalSkills: {
        type: Number,
        min: 0,
        max: 100,
        default: DEFAULT_ATS_CONFIGURATION.weights.technicalSkills,
      },
      relevantExperience: {
        type: Number,
        min: 0,
        max: 100,
        default: DEFAULT_ATS_CONFIGURATION.weights.relevantExperience,
      },
      requiredTechnologies: {
        type: Number,
        min: 0,
        max: 100,
        default: DEFAULT_ATS_CONFIGURATION.weights.requiredTechnologies,
      },
      responsibilities: {
        type: Number,
        min: 0,
        max: 100,
        default: DEFAULT_ATS_CONFIGURATION.weights.responsibilities,
      },
      educationCertifications: {
        type: Number,
        min: 0,
        max: 100,
        default: DEFAULT_ATS_CONFIGURATION.weights.educationCertifications,
      },
      otherRequirements: {
        type: Number,
        min: 0,
        max: 100,
        default: DEFAULT_ATS_CONFIGURATION.weights.otherRequirements,
      },
    },
    scoreBands: {
      strongMatchMin: {
        type: Number,
        min: 1,
        max: 100,
        default: DEFAULT_ATS_CONFIGURATION.scoreBands.strongMatchMin,
      },
      goodMatchMin: {
        type: Number,
        min: 1,
        max: 99,
        default: DEFAULT_ATS_CONFIGURATION.scoreBands.goodMatchMin,
      },
      moderateMatchMin: {
        type: Number,
        min: 0,
        max: 98,
        default: DEFAULT_ATS_CONFIGURATION.scoreBands.moderateMatchMin,
      },
    },
  },
  { _id: false }
);

const systemSettingSchema = new Schema<ISystemSetting>(
  {
    singletonKey: {
      type: String,
      enum: ["global"],
      default: "global",
      required: true,
    },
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

    notificationSettings: {
      type: notificationSettingsSchema,
      default: () => ({}),
    },

    atsConfiguration: {
      type: atsConfigurationSchema,
      default: () => DEFAULT_ATS_CONFIGURATION,
    },
  },
  {
    timestamps: true,
  }
);

systemSettingSchema.index(
  { singletonKey: 1 },
  { unique: true, sparse: true }
);

const SystemSetting = mongoose.model<ISystemSetting>(
  "SystemSetting",
  systemSettingSchema
);

export default SystemSetting;
