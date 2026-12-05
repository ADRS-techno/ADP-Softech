import { apiRequest, apiUpload } from "@/services/api-client";

type CandidateCreationResponse = {
  success: boolean;
  candidate: { id: string; fullName: string; email: string; expiresAt: string };
};

type ApplicationSubmissionResponse = {
  success: boolean;
  message: string;
  application: {
    applicationId: string;
    jobId: string;
    jobTitle: string;
    status: string;
    appliedAt: string;
    resumeVersion?: number;
  };
  resubmitted: boolean;
  notificationStatus?: {
    candidateAcknowledgement: "sent" | "disabled" | "failed";
    internalNotification: "sent" | "disabled" | "failed";
  };
};

export type PublicCandidateInput = {
  fullName: string;
  email: string;
  mobileNumber: string;
  consent: true;
  clientSharingConsent: true;
  currentLocation: string;
  totalExperience: number;
  relevantExperience?: number;
  primarySkills: string;
  currentNoticePeriod: string;
};

export async function createPublicCandidate(
  candidate: PublicCandidateInput,
): Promise<string> {
  const response = await apiRequest<CandidateCreationResponse>("/candidates", {
    method: "POST",
    body: candidate,
    token: null,
  });
  return response.candidate.id;
}

export async function requestApplicationVerification(
  candidateId: string,
  jobId: string,
): Promise<void> {
  await apiRequest("/applications/verification", {
    method: "POST",
    body: { candidateId, jobId },
    token: null,
  });
}

export async function submitPublicApplication(input: {
  candidateId: string;
  jobId: string;
  verificationCode: string;
  resume: File;
}): Promise<
  ApplicationSubmissionResponse["application"] &
    Pick<ApplicationSubmissionResponse, "notificationStatus">
> {
  const body = new FormData();
  body.set("candidateId", input.candidateId);
  body.set("jobId", input.jobId);
  body.set("verificationCode", input.verificationCode);
  body.set("resume", input.resume);

  const response = await apiUpload<ApplicationSubmissionResponse>(
    "/applications",
    body,
    null,
  );
  return {
    ...response.application,
    notificationStatus: response.notificationStatus,
  };
}
