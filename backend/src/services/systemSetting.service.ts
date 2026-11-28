
import SystemSetting from "../models/SystemSetting";
import type { ISystemSetting } from "../models/SystemSetting";

export const getSystemSettings = async () => {
  let settings = await SystemSetting.findOne();

  if (!settings) {
    settings = await SystemSetting.create({
      companyName: "ADP Softech",
      companyEmail: "admin@adpsoftech.com",
      companyPhone: "",
      timezone: "Asia/Kolkata",
      dateFormat: "DD-MM-YYYY",
      applicationName: "ADP Softech ATS",
      maintenanceMode: false,
    });
  }

  return settings;
};

export const updateSystemSettings = async (
  data: Partial<ISystemSetting>
) => {
  const settings = await getSystemSettings();

  Object.assign(settings, data);

  await settings.save();

  return settings;
};
