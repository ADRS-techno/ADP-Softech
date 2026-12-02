import { apiRequest, getStoredSession } from "@/services/api-client";
import type {
  ATSCandidateReport,
  ATSDistributionReport,
  ATSAnalysis,
  ATSConfiguration,
  ATSJobReportResponse,
  ATSProcessingStatus,
  ATSRecruiterReportResponse,
  ATSReportFilters,
  ATSResultsFilters,
  ATSScoreBand,
  ATSSkillsReport,
} from "@/types/admin-workflows";

type ATSResultsResponse = {
  analyses: ATSAnalysis[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
};

export async function getATSResults(filters: ATSResultsFilters) {
  return apiRequest<ATSResultsResponse>("/ats/results", {
    query: Object.fromEntries(
      Object.entries(filters).map(([key, value]) => [
        key,
        value === undefined ? undefined : String(value),
      ]),
    ),
  });
}

export async function getATSAnalysis(applicationId: string): Promise<ATSAnalysis> {
  const response = await apiRequest<{ analysis: ATSAnalysis }>(
    `/ats/applications/${applicationId}`,
  );
  return response.analysis;
}

export async function getATSAnalysisHistory(
  applicationId: string,
): Promise<ATSAnalysis[]> {
  const response = await apiRequest<{ analyses: ATSAnalysis[] }>(
    `/ats/applications/${applicationId}/history`,
    { query: { page: "1", limit: "20" } },
  );
  return response.analyses;
}

export async function requestATSAnalysis(
  applicationId: string,
): Promise<ATSAnalysis> {
  const response = await apiRequest<{ analysis: ATSAnalysis }>(
    `/ats/applications/${applicationId}/analyze`,
    { method: "POST" },
  );
  return response.analysis;
}

export async function retryATSAnalysis(
  applicationId: string,
): Promise<ATSAnalysis> {
  const response = await apiRequest<{ analysis: ATSAnalysis }>(
    `/ats/applications/${applicationId}/retry`,
    { method: "POST" },
  );
  return response.analysis;
}

export async function reprocessATSAnalysis(
  applicationId: string,
): Promise<ATSAnalysis> {
  const response = await apiRequest<{ analysis: ATSAnalysis }>(
    `/ats/applications/${applicationId}/reprocess`,
    { method: "POST" },
  );
  return response.analysis;
}

export async function addATSRecruiterNote(
  applicationId: string,
  note: string,
): Promise<ATSAnalysis> {
  const response = await apiRequest<{ analysis: ATSAnalysis }>(
    `/ats/applications/${applicationId}/notes`,
    { method: "POST", body: { note } },
  );
  return response.analysis;
}

export async function overrideATSAssessment(
  analysisId: string,
  body: {
    decision: "shortlist" | "review" | "reject";
    score?: number;
    reason: string;
  },
): Promise<ATSAnalysis> {
  const response = await apiRequest<{ analysis: ATSAnalysis }>(
    `/ats/analysis/${analysisId}/override`,
    { method: "POST", body },
  );
  return response.analysis;
}

export async function getATSConfiguration(): Promise<ATSConfiguration> {
  const response = await apiRequest<{ configuration: ATSConfiguration }>(
    "/ats/config",
  );
  return response.configuration;
}

export async function updateATSConfiguration(
  configuration: ATSConfiguration,
): Promise<ATSConfiguration> {
  const response = await apiRequest<{ configuration: ATSConfiguration }>(
    "/ats/config",
    { method: "PATCH", body: configuration },
  );
  return response.configuration;
}

export async function getATSDistribution(
  filters: ATSReportFilters = {},
): Promise<ATSDistributionReport> {
  const response = await apiRequest<{
    report: ATSDistributionReport;
  }>("/reports/ats/distribution", { query: reportQuery(filters) });
  return response.report;
}

function reportQuery(filters: ATSReportFilters) {
  return Object.fromEntries(
    Object.entries(filters).map(([key, value]) => [
      key,
      value === undefined ? undefined : String(value),
    ]),
  );
}

export async function getATSJobsReport(
  filters: ATSReportFilters,
): Promise<ATSJobReportResponse> {
  const response = await apiRequest<{ report: ATSJobReportResponse }>(
    "/reports/ats/jobs",
    { query: reportQuery(filters) },
  );
  return response.report;
}

export async function getATSSkillsReport(
  filters: ATSReportFilters,
): Promise<ATSSkillsReport> {
  const response = await apiRequest<{ report: ATSSkillsReport }>(
    "/reports/ats/skills",
    { query: reportQuery(filters) },
  );
  return response.report;
}

export async function getATSRecruiterReport(
  filters: ATSReportFilters,
): Promise<ATSRecruiterReportResponse> {
  const response = await apiRequest<{ report: ATSRecruiterReportResponse }>(
    "/reports/ats/recruiters",
    { query: reportQuery(filters) },
  );
  return response.report;
}

export async function getATSCandidateReport(
  candidateId: string,
  filters: ATSReportFilters,
): Promise<ATSCandidateReport> {
  const response = await apiRequest<{ report: ATSCandidateReport }>(
    `/reports/ats/candidates/${encodeURIComponent(candidateId)}`,
    { query: reportQuery(filters) },
  );
  return response.report;
}

export async function exportATSReport(
  type: "distribution" | "jobs" | "skills" | "recruiters" | "candidate",
  filters: ATSReportFilters,
  format: "csv" | "xlsx",
  candidateId?: string,
): Promise<{ blob: Blob; fileName: string }> {
  const base =
    process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") ||
    "http://localhost:5000/api";
  const url = new URL(`${base}/reports/ats/export`);
  url.searchParams.set("type", type);
  url.searchParams.set("format", format);
  if (candidateId) url.searchParams.set("candidateId", candidateId);
  Object.entries(filters).forEach(([key, value]) => {
    if (value !== undefined) url.searchParams.set(key, String(value));
  });
  const token = getStoredSession()?.token;
  const response = await fetch(url.toString(), {
    credentials: "include",
    headers: token ? { Authorization: `Bearer ${token}` } : {},
  });
  if (!response.ok) {
    const payload = (await response.json().catch(() => ({}))) as {
      message?: string;
    };
    throw new Error(payload.message || "Unable to export ATS report.");
  }
  const disposition = response.headers.get("content-disposition");
  const fileName = disposition?.match(/filename="?([^";]+)"?/i)?.[1];
  return {
    blob: await response.blob(),
    fileName: fileName || `adp-ats-${type}-report.${format}`,
  };
}

export type { ATSProcessingStatus, ATSScoreBand };
