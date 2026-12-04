
import SystemSetting from "../models/SystemSetting";
import type { ISystemSetting } from "../models/SystemSetting";
import { DEFAULT_ATS_CONFIGURATION } from "../ats/config";

const singletonKey = "global" as const;
const defaultSettings = {
  singletonKey,
  companyName: "ADP Softech",
  companyEmail: "admin@adpsoftech.com",
  companyPhone: "",
  timezone: "Asia/Kolkata",
  dateFormat: "DD-MM-YYYY",
  applicationName: "ADP Softech ATS",
  maintenanceMode: false,
  notificationSettings: {
    candidateAcknowledgementEnabled: false,
    internalNotificationEnabled: false,
    internalRecipients: [],
  },
  atsConfiguration: DEFAULT_ATS_CONFIGURATION,
};

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

export const getSystemSettings = async () => {
  const existing = await SystemSetting.findOne({ singletonKey });
  if (existing) return existing;

  const legacy = await SystemSetting.findOne({
    singletonKey: { $exists: false },
  }).sort({ createdAt: 1 });
  if (legacy) {
    try {
      const migrated = await SystemSetting.findOneAndUpdate(
        { _id: legacy._id, singletonKey: { $exists: false } },
        { $set: { singletonKey } },
        { new: true, runValidators: true }
      );
      if (migrated) return migrated;
    } catch (error: unknown) {
      if (isDuplicateKeyError(error)) {
        const concurrent = await SystemSetting.findOne({ singletonKey });
        if (concurrent) return concurrent;
      }
      throw error;
    }
  }

  try {
    return await SystemSetting.findOneAndUpdate(
      { singletonKey },
      { $setOnInsert: defaultSettings },
      { new: true, upsert: true, runValidators: true, setDefaultsOnInsert: true }
    );
  } catch (error: unknown) {
    if (isDuplicateKeyError(error)) {
      const concurrent = await SystemSetting.findOne({ singletonKey });
      if (concurrent) return concurrent;
    }
    throw error;
  }
};

export const updateSystemSettings = async (
  data: Partial<
    Pick<
      ISystemSetting,
      | "companyName"
      | "companyEmail"
      | "companyPhone"
      | "timezone"
      | "dateFormat"
      | "applicationName"
      | "maintenanceMode"
      | "notificationSettings"
      | "atsConfiguration"
    >
  >
) => {
  await getSystemSettings();
  const settings = await SystemSetting.findOneAndUpdate(
    { singletonKey },
    { $set: data },
    { new: true, runValidators: true }
  );
  if (!settings) throw new Error("System settings record not found");
  return settings;
};
