import { ApiClientError, apiRequest } from "@/services/api-client";
import type { PublicJob } from "@/constants/public-content";

type PublicJobRecord = Omit<
  PublicJob,
  "department" | "employmentType" | "workMode" | "experience" | "experienceRange" | "deadline"
> & {
  employmentType: string;
  workMode: string;
  experience: string;
  experienceRange: string;
  deadline: string | null;
};

type PublishedJobsResponse = {
  success: boolean;
  jobs: PublicJobRecord[];
  totalPages: number;
};

type PublishedJobResponse = {
  success: boolean;
  job: PublicJobRecord;
};

function toPublicJob(job: PublicJobRecord): PublicJob {
  return {
    ...job,
    employmentType: job.employmentType
      .split("_")
      .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
      .join("-"),
    workMode: job.workMode.charAt(0).toUpperCase() + job.workMode.slice(1),
    deadline: job.deadline
      ? new Date(job.deadline).toLocaleDateString()
      : "Not specified",
  };
}

export async function getPublishedJobs(): Promise<PublicJob[]> {
  const firstPage = await apiRequest<PublishedJobsResponse>("/jobs/public", {
    query: { page: "1", limit: "100" },
    token: null,
  });
  const pages = await Promise.all(
    Array.from({ length: Math.max(0, firstPage.totalPages - 1) }, (_, index) =>
      apiRequest<PublishedJobsResponse>("/jobs/public", {
        query: { page: String(index + 2), limit: "100" },
        token: null,
      }),
    ),
  );

  return [firstPage, ...pages].flatMap((page) => page.jobs.map(toPublicJob));
}

export async function getPublishedJob(jobId: string): Promise<PublicJob | null> {
  try {
    const response = await apiRequest<PublishedJobResponse>(
      `/jobs/public/${encodeURIComponent(jobId)}`,
      { token: null },
    );
    return toPublicJob(response.job);
  } catch (error) {
    if (error instanceof ApiClientError && error.status === 404) {
      return null;
    }
    throw error;
  }
}
