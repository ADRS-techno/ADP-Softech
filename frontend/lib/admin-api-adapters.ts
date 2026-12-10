import type {
  ApiApplication,
  ApiCandidateRef,
  ApiJob,
  ApiUser,
  BackendApplicationStatus,
  BackendJobStatus,
  BackendWorkMode,
} from "@/types/api";

export const applicationStatusLabel: Record<BackendApplicationStatus, string> = {
  new_application: "New Application", resume_under_review: "Resume Under Review",
  shortlisted: "Shortlisted", technical_screening: "Technical Screening",
  interview_scheduled: "Interview Scheduled", selected: "Selected", rejected: "Rejected",
  on_hold: "On Hold", submitted_to_client: "Submitted to Client",
  client_approved: "Client Approved", client_rejected: "Client Rejected", hired: "Hired / Joined",
};

export const jobStatusLabel: Record<BackendJobStatus, string> = {
  draft: "Draft", active: "Active", on_hold: "On Hold", closed: "Closed", archived: "Archived",
};

export function candidateOf(application: ApiApplication): ApiCandidateRef | undefined {
  return typeof application.candidate === "string" ? undefined : application.candidate;
}

export function jobOf(application: ApiApplication): ApiJob | undefined {
  return typeof application.job === "string" ? undefined : application.job;
}

export function userName(user?: string | ApiUser): string {
  return typeof user === "object" && user ? user.name : "Unassigned";
}

export function jobClientName(job: ApiJob): string {
  return typeof job.client === "string" ? "Client" : job.client.companyName;
}

export function workModeLabel(value: BackendWorkMode): string {
  return value === "onsite" ? "On-site" : value[0].toUpperCase() + value.slice(1);
}

/**
 * Format experience range for display.
 * - Single value: "6 Years"
 * - Range: "3-5 Years"
 * - Open-ended: "6+ Years"
 */
export function formatExperience(min: number | null | undefined, max: number | null | undefined): string {
  if (min == null) return "Not specified";
  if (max == null) return `${min}+ Years`;
  if (min === max) return `${min} ${min === 1 ? 'Year' : 'Years'}`;
  return `${min}-${max} Years`;
}
