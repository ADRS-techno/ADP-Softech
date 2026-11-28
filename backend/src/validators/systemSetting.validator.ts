
import { z } from "zod";

export const systemSettingSchema = z.object({
  companyName: z.string().trim().min(2).max(100),
  companyEmail: z.string().trim().email(),
  companyPhone: z.string().trim().max(20).optional(),
  timezone: z.string().trim().min(1),
  dateFormat: z.string().trim().min(1),
  applicationName: z.string().trim().min(2).max(100),
  maintenanceMode: z.boolean(),
});

export const updateSystemSettingSchema = systemSettingSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  {
    message: "At least one setting must be provided",
  }
);
