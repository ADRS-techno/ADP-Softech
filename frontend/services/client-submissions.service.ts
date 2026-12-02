import { apiRequest } from "@/services/api-client";
import type {
  ClientSubmission,
  ClientSubmissionPage,
  ClientSubmissionStatus,
} from "@/types/admin-workflows";

export async function getClientSubmissions(
  applicationId: string,
  page = 1,
  limit = 20,
): Promise<ClientSubmissionPage> {
  const response = await apiRequest<ClientSubmissionPage>(
    `/applications/${applicationId}/client-submissions`,
    { query: { page: String(page), limit: String(limit) } },
  );
  return response;
}

export async function createClientSubmission(
  applicationId: string,
): Promise<ClientSubmission> {
  const response = await apiRequest<{ submission: ClientSubmission }>(
    `/applications/${applicationId}/client-submissions`,
    { method: "POST" },
  );
  return response.submission;
}

export async function updateClientSubmission(
  submissionId: string,
  body: { status: ClientSubmissionStatus; feedback?: string },
): Promise<ClientSubmission> {
  const response = await apiRequest<{ submission: ClientSubmission }>(
    `/applications/client-submissions/${submissionId}`,
    { method: "PATCH", body },
  );
  return response.submission;
}
