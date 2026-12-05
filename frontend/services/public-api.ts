import type { PublicJob } from "@/constants/public-content";

const DEFAULT_PUBLIC_API_ORIGIN = "http://localhost:5000";

export function getPublicApiBaseUrl(): string {
  const configuredBase = process.env.NEXT_PUBLIC_API_BASE_URL?.trim();
  if (configuredBase) {
    return configuredBase.replace(/\/+$/, "").replace(/\/api$/, "");
  }

  const legacyApiUrl = process.env.NEXT_PUBLIC_API_URL?.trim();
  if (legacyApiUrl) {
    return legacyApiUrl.replace(/\/+$/, "").replace(/\/api$/, "");
  }

  return DEFAULT_PUBLIC_API_ORIGIN;
}

export class PublicApiError extends Error {
  status: number;
  errors?: string[];

  constructor(status: number, message: string, errors?: string[]) {
    super(message);
    this.name = "PublicApiError";
    this.status = status;
    this.errors = errors;
  }
}

export type BackendPublicJob = {
  id: string;
  jobId: string;
  title: string;
  department?: string;
  location: string;
  employmentType: "permanent" | "contract" | "contract_to_hire" | "other" | string;
  workMode: "remote" | "hybrid" | "onsite" | string;
  experience: string;
  experienceRange?: string;
  deadline: string | null;
  status: "Published" | string;
  summary: string;
  description: string;
  responsibilities: string[];
  requirements: string[];
  skills: string[];
  isPublished: boolean;
  isActive: boolean;
  postedDate: string;
  positions?: number;
  workTimings?: string;
  timeZone?: string;
  budget?: string;
};

export type PublicJobsResponse = {
  success: boolean;
  message: string;
  jobs: BackendPublicJob[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
};

export type PublicJobDetailResponse = {
  success: boolean;
  message: string;
  job: BackendPublicJob;
};

export type CreateCandidatePayload = {
  fullName: string;
  email: string;
  mobileNumber: string;
  consent: true;
  clientSharingConsent: true;
  currentLocation?: string;
  totalExperience?: number;
  relevantExperience?: number;
  primarySkills?: string[] | string;
  currentNoticePeriod?: string;
};

export type CreateCandidateResponse = {
  success: boolean;
  message: string;
  candidate: {
    _id?: string;
    id?: string;
    fullName?: string;
    email?: string;
  };
};

export type SubmitApplicationResponse = {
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
  resubmitted?: boolean;
  notificationStatus?: {
    candidateAcknowledgement: "sent" | "disabled" | "failed";
    internalNotification: "sent" | "disabled" | "failed";
  };
};

export type EmployerInquiryPayload = {
  companyName: string;
  contactPerson: string;
  email: string;
  phone?: string;
  jobTitle: string;
  skills: string;
  experience?: string;
  positions: number;
  workMode: "Remote" | "Hybrid" | "On-site";
  location: string;
  engagementType: "Permanent" | "Contract" | "Contract-to-hire" | "Dedicated team";
  timeline?: string;
  message?: string;
};

export type EmployerInquiryResponse = {
  success: boolean;
  message: string;
  notificationStatus?: "sent" | "disabled" | "failed";
  inquiry: {
    id: string;
    receivedAt: string;
    status: string;
  };
};

const WORK_MODE_LABELS: Record<string, string> = {
  remote: "Remote",
  hybrid: "Hybrid",
  onsite: "On-site",
};

const EMPLOYMENT_TYPE_LABELS: Record<string, string> = {
  permanent: "Permanent",
  contract: "Contract",
  contract_to_hire: "Contract-to-hire",
  other: "Other",
};

export function adaptBackendPublicJob(raw: BackendPublicJob): PublicJob {
  const workModeKey = raw.workMode.toLowerCase();
  const employmentKey = raw.employmentType.toLowerCase();
  const formattedDeadline = raw.deadline
    ? new Date(raw.deadline).toLocaleDateString("en-GB", {
        day: "2-digit",
        month: "short",
        year: "numeric",
      })
    : "Open";

  return {
    id: raw.jobId,
    jobId: raw.jobId,
    title: raw.title,
    department: raw.department?.trim() || undefined,
    location: raw.location,
    employmentType: EMPLOYMENT_TYPE_LABELS[employmentKey] ?? raw.employmentType,
    workMode: WORK_MODE_LABELS[workModeKey] ?? raw.workMode,
    experience: raw.experience,
    experienceRange: raw.experienceRange || raw.experience,
    deadline: formattedDeadline,
    status: "Published",
    summary: raw.summary,
    description: raw.description,
    responsibilities: raw.responsibilities ?? [],
    requirements: raw.requirements ?? [],
    skills: raw.skills ?? [],
    isPublished: raw.isPublished,
    isActive: raw.isActive,
    postedDate: raw.postedDate,
  };
}

async function parseApiResponse<T>(response: Response): Promise<T> {
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) {
    const errors = Array.isArray(payload?.errors)
      ? payload.errors.filter((e: unknown): e is string => typeof e === "string")
      : undefined;
    const message =
      (typeof payload?.message === "string" && payload.message) ||
      `Request failed with status ${response.status}`;
    throw new PublicApiError(response.status, message, errors);
  }
  return payload as T;
}

export async function fetchPublicJobs(params?: {
  page?: number;
  limit?: number;
  search?: string;
  location?: string;
  workMode?: "remote" | "hybrid" | "onsite";
}): Promise<{ jobs: PublicJob[]; total: number; page: number; totalPages: number }> {
  const url = new URL(`${getPublicApiBaseUrl()}/api/jobs/public`);
  if (params?.page) url.searchParams.set("page", String(params.page));
  if (params?.limit) url.searchParams.set("limit", String(params.limit));
  if (params?.search) url.searchParams.set("search", params.search);
  if (params?.location) url.searchParams.set("location", params.location);
  if (params?.workMode) url.searchParams.set("workMode", params.workMode);

  const response = await fetch(url.toString(), {
    method: "GET",
    cache: "no-store",
  });
  const data = await parseApiResponse<PublicJobsResponse>(response);
  return {
    jobs: data.jobs.map(adaptBackendPublicJob),
    total: data.total,
    page: data.page,
    totalPages: data.totalPages,
  };
}

export async function fetchPublicJobById(jobId: string): Promise<PublicJob> {
  const normalized = jobId.trim();
  const url = `${getPublicApiBaseUrl()}/api/jobs/public/${encodeURIComponent(normalized)}`;
  const response = await fetch(url, {
    method: "GET",
    cache: "no-store",
  });
  const data = await parseApiResponse<PublicJobDetailResponse>(response);
  return adaptBackendPublicJob(data.job);
}

export async function createPublicCandidate(
  payload: CreateCandidatePayload,
): Promise<string> {
  const response = await fetch(`${getPublicApiBaseUrl()}/api/candidates`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  const data = await parseApiResponse<CreateCandidateResponse>(response);
  const candidateId = data.candidate?._id || data.candidate?.id;
  if (!candidateId) {
    throw new PublicApiError(500, "Candidate ID was missing from the server response.");
  }
  return candidateId;
}

export async function requestApplicationVerification(
  candidateId: string,
  jobId: string,
): Promise<{ success: boolean; message: string }> {
  const response = await fetch(
    `${getPublicApiBaseUrl()}/api/applications/verification`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ candidateId, jobId }),
    },
  );
  return parseApiResponse<{ success: boolean; message: string }>(response);
}

export async function submitPublicApplication(
  formData: FormData,
): Promise<SubmitApplicationResponse> {
  const response = await fetch(`${getPublicApiBaseUrl()}/api/applications`, {
    method: "POST",
    body: formData,
  });
  return parseApiResponse<SubmitApplicationResponse>(response);
}

export async function submitEmployerInquiry(
  payload: EmployerInquiryPayload,
): Promise<EmployerInquiryResponse> {
  const response = await fetch(`${getPublicApiBaseUrl()}/api/employer-inquiries`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(payload),
  });
  return parseApiResponse<EmployerInquiryResponse>(response);
}
