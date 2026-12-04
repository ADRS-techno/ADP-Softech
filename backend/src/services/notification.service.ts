import nodemailer from "nodemailer";
import { env } from "../config/env";
import { getSystemSettings } from "./systemSetting.service";

export type NotificationDelivery = "sent" | "disabled" | "failed";

type MailContent = {
  subject: string;
  text: string;
};

const sendMail = async (recipients: string[], content: MailContent) => {
  const credentialsAreIncomplete =
    Boolean(env.SMTP_USER) !== Boolean(env.SMTP_PASSWORD);
  if (
    !env.SMTP_HOST ||
    !env.SMTP_PORT ||
    !env.SMTP_FROM ||
    credentialsAreIncomplete
  ) {
    throw new Error("SMTP notification delivery is not configured");
  }

  const secure = env.SMTP_SECURE || env.SMTP_PORT === 465;
  const transporter = nodemailer.createTransport({
    host: env.SMTP_HOST,
    port: env.SMTP_PORT,
    secure,
    requireTLS: !secure,
    auth:
      env.SMTP_USER && env.SMTP_PASSWORD
        ? { user: env.SMTP_USER, pass: env.SMTP_PASSWORD }
        : undefined,
    tls: { minVersion: "TLSv1.2" },
  });
  await transporter.sendMail({
    from: env.SMTP_FROM,
    to: recipients[0],
    bcc: recipients.length > 1 ? recipients.slice(1) : undefined,
    subject: content.subject,
    text: content.text,
  });
};

const reportDeliveryFailure = (workflow: string, error: unknown) => {
  console.error(`${workflow} notification delivery failed`, {
    errorName: error instanceof Error ? error.name : "UnknownError",
  });
};

export async function notifyInternalRecipients(
  content: MailContent,
): Promise<NotificationDelivery> {
  try {
    const settings = await getSystemSettings();
    const notificationSettings = settings.notificationSettings;
    if (!notificationSettings?.internalNotificationEnabled) return "disabled";
    if (notificationSettings.internalRecipients.length === 0) {
      reportDeliveryFailure("Internal", new Error("No recipients configured"));
      return "failed";
    }

    await sendMail(notificationSettings.internalRecipients, content);
    return "sent";
  } catch (error: unknown) {
    reportDeliveryFailure("Internal", error);
    return "failed";
  }
}

export async function notifyApplicationSubmission(input: {
  candidateName: string;
  candidateEmail: string;
  applicationId: string;
  jobId: string;
  jobTitle: string;
}): Promise<{
  candidateAcknowledgement: NotificationDelivery;
  internalNotification: NotificationDelivery;
}> {
  let candidateAcknowledgement: NotificationDelivery = "disabled";
  try {
    const settings = await getSystemSettings();
    if (settings.notificationSettings?.candidateAcknowledgementEnabled) {
      await sendMail([input.candidateEmail], {
        subject: `Application received: ${input.jobTitle}`,
        text: `Hello ${input.candidateName},\n\nYour application for ${input.jobTitle} (${input.jobId}) has been received. Your application reference is ${input.applicationId}. Our recruitment team will review it; this confirmation does not promise an interview or selection.\n\nADP Softech`,
      });
      candidateAcknowledgement = "sent";
    }
  } catch (error: unknown) {
    reportDeliveryFailure("Candidate acknowledgement", error);
    candidateAcknowledgement = "failed";
  }

  const internalNotification = await notifyInternalRecipients({
    subject: `New application: ${input.jobTitle}`,
    text: [
      `Application: ${input.applicationId}`,
      `Candidate: ${input.candidateName}`,
      `Email: ${input.candidateEmail}`,
      `Job: ${input.jobTitle} (${input.jobId})`,
    ].join("\n"),
  });

  return { candidateAcknowledgement, internalNotification };
}
