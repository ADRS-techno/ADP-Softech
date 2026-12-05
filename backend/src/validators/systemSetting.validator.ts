
import { z } from "zod";

const notificationSettingsSchema = z
  .object({
    candidateAcknowledgementEnabled: z.boolean(),
    internalNotificationEnabled: z.boolean(),
    internalRecipients: z.array(z.string().trim().email()).max(20),
  })
  .superRefine((settings, context) => {
    if (settings.internalNotificationEnabled && settings.internalRecipients.length === 0) {
      context.addIssue({
        code: "custom",
        message: "Add at least one internal recipient before enabling notifications.",
        path: ["internalRecipients"],
      });
    }
  });

export const systemSettingSchema = z.object({
  companyName: z.string().trim().min(2).max(100),
  companyEmail: z.string().trim().email(),
  companyPhone: z.string().trim().max(20).optional(),
  timezone: z.string().trim().min(1),
  dateFormat: z.string().trim().min(1),
  applicationName: z.string().trim().min(2).max(100),
  maintenanceMode: z.boolean(),
  notificationSettings: notificationSettingsSchema,
});

export const updateSystemSettingSchema = systemSettingSchema.partial().refine(
  (data) => Object.keys(data).length > 0,
  {
    message: "At least one setting must be provided",
  }
);
