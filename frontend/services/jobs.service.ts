import { apiRequest, apiUpload } from "@/services/api-client";
import type {
  ApiJob,
  BackendJobStatus,
  BackendWorkMode,
  CreateJobPayload,
} from "@/types/api";

type JobsListResponse = {
  success: boolean;
  message: string;
  total: number;
  jobs: ApiJob[];
};

type JobResponse = {
  success: boolean;
  message: string;
  job: ApiJob;
};

export async function getJobs(): Promise<ApiJob[]> {
  const response = await apiRequest<JobsListResponse>("/jobs");
  return response.jobs;
}

export async function getJobById(id: string): Promise<ApiJob> {
  const response = await apiRequest<JobResponse>(`/jobs/${id}`);
  return response.job;
}

export async function createJob(payload: CreateJobPayload): Promise<ApiJob> {
  const response = await apiRequest<JobResponse>("/jobs", {
    method: "POST",
    body: payload,
  });
  return response.job;
}

export async function updateJob(
  id: string,
  payload: Partial<CreateJobPayload>,
): Promise<ApiJob> {
  const response = await apiRequest<JobResponse>(`/jobs/${id}`, {
    method: "PATCH",
    body: payload,
  });
  return response.job;
}

export async function updateJobStatus(
  id: string,
  status: BackendJobStatus,
): Promise<ApiJob> {
  const response = await apiRequest<JobResponse>(`/jobs/${id}/status`, {
    method: "PATCH",
    body: { status },
  });
  return response.job;
}

export async function updateJobPublication(
  id: string,
  isPublished: boolean,
): Promise<ApiJob> {
  const response = await apiRequest<JobResponse>(`/jobs/${id}/publication`, {
    method: "PATCH",
    body: { isPublished },
  });
  return response.job;
}

export async function deleteJob(id: string): Promise<ApiJob> {
  const response = await apiRequest<JobResponse>(`/jobs/${id}`, {
    method: "DELETE",
  });
  return response.job;
}

type ExtractJdTextResponse = {
  success: boolean;
  message: string;
  fileName: string;
  text: string;
};

export async function extractJobDescriptionText(file: File): Promise<string> {
  const formData = new FormData();
  formData.append("file", file);
  const response = await apiUpload<ExtractJdTextResponse>(
    "/jobs/extract-jd",
    formData,
  );
  return response.text;
}

export type ParsedJobDescriptionFields = {
  jobTitle: string | null;
  jobCode: string | null;
  department: string | null;
  employmentType: string | null;
  workMode: BackendWorkMode | null;
  experienceMin: number | null;
  experienceMax: number | null;
  location: string | null;
  salaryMin: number | null;
  salaryMax: number | null;
  currency: string | null;
  skills: string[];
  education: string | null;
  responsibilities: string | null;
  requirements: string | null;
  description: string | null;
  companyName: string | null;
  numberOfOpenings: number | null;
  benefits: string | null;
};

type ParseJobDescriptionResponse = {
  success: boolean;
  message: string;
  jobDescription: ParsedJobDescriptionFields & { rawJdText?: string };
};

export async function parseJobDescriptionText(
  text: string,
): Promise<ParsedJobDescriptionFields> {
  const response = await apiRequest<ParseJobDescriptionResponse>("/jobs/parse", {
    method: "POST",
    body: { text },
  });
  return response.jobDescription;
}

/**
 * Parse an uploaded JD file in a single request. The backend extracts the
 * document text and parses it server-side; going through
 * extract-then-parse in two round trips loses the file context and doubles
 * the failure modes.
 */
export async function parseJobDescriptionFile(
  file: File,
): Promise<ParsedJobDescriptionFields> {
  const formData = new FormData();
  formData.append("file", file);
  const response = await apiUpload<ParseJobDescriptionResponse>(
    "/jobs/parse",
    formData,
  );
  return response.jobDescription;
}
