"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { Pagination } from "@/components/ui/pagination";
import { StatusBadge } from "@/components/ui/status-badge";
import { AtsMatchDistribution } from "@/components/admin/ats-match-distribution";
import { useAsyncData } from "@/hooks/use-async-data";
import { useAuth } from "@/hooks/use-auth";
import { exportReports, getReports } from "@/services/admin-management.service";
import {
  exportATSReport,
  getATSCandidateReport,
  getATSDistribution,
  getATSJobsReport,
  getATSRecruiterReport,
  getATSResults,
  getATSSkillsReport,
} from "@/services/ats.service";
import { getClients } from "@/services/clients.service";
import { getJobs } from "@/services/jobs.service";
import { getRecruiters } from "@/services/users.service";
import type {
  ATSCandidateReport,
  ATSDistributionReport,
  ATSJobReportResponse,
  ATSProcessingStatus,
  ATSRecruiterReportResponse,
  ATSReportFilters,
  ATSScoreBand,
  ATSSkillsReport,
} from "@/types/admin-workflows";
import type {
  ApiClient,
  ApiJob,
  ApiReports,
  ApiUser,
  DashboardFilters,
} from "@/types/api";

type ReportFilters = Required<DashboardFilters>;
type ReportSelectors = { clients: ApiClient[]; recruiters: ApiUser[] };
type ATSReportType =
  | "distribution"
  | "jobs"
  | "skills"
  | "recruiters"
  | "candidate";
type RecruitmentExportType = "summary" | "applications" | "candidates";
type CandidateOption = { id: string; label: string };
type ClientReportRow = {
  id: string;
  name: string;
  jobs: number;
  applications: number;
  submittedToClient: number;
  clientApproved: number;
  clientRejected: number;
};

const pageSize = 20;
const candidateOptionLimit = 100;
const atsProcessingStatuses: ATSProcessingStatus[] = [
  "pending",
  "processing",
  "completed",
  "failed",
];
const emptyFilters: ReportFilters = {
  startDate: "",
  endDate: "",
  recruiterId: "",
  clientId: "",
  jobId: "",
};

const inputClassName =
  "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-teal-700 focus:ring-2 focus:ring-teal-100";

const reportTabs: Array<{ id: "jobs" | "skills" | "recruiters" | "candidate"; label: string }> = [
  { id: "jobs", label: "Job ATS report" },
  { id: "skills", label: "Skills ATS report" },
  { id: "recruiters", label: "Recruiter performance" },
  { id: "candidate", label: "Candidate ATS report" },
];

const bandColors: Record<ATSScoreBand, string> = {
  strong_match: "bg-emerald-500",
  good_match: "bg-blue-600",
  moderate_match: "bg-amber-500",
  low_match: "bg-rose-500",
};

function toReportQuery(filters: ReportFilters) {
  return Object.fromEntries(
    Object.entries(filters).map(([key, value]) => [
      key,
      value || undefined,
    ]),
  );
}

function toATSFilters(
  filters: ReportFilters,
  page: number,
): ATSReportFilters {
  return {
    page,
    limit: pageSize,
    startDate: filters.startDate || undefined,
    endDate: filters.endDate || undefined,
    recruiterId: filters.recruiterId || undefined,
    clientId: filters.clientId || undefined,
    jobId: filters.jobId || undefined,
  };
}

function displayError(error: unknown) {
  return error instanceof Error ? error.message : "Unable to load this report.";
}

function relationId(value: string | { _id?: string } | undefined) {
  return typeof value === "string" ? value : value?._id ?? "";
}

function applicationStatusLabel(status: string) {
  return status
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");
}

function formatPercent(value: number) {
  return `${Math.round(value)}%`;
}

function formatBand(band: ATSScoreBand) {
  return band
    .split("_")
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}

function formatDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

function formatInputDate(date: Date) {
  const month = String(date.getMonth() + 1).padStart(2, "0");
  const day = String(date.getDate()).padStart(2, "0");
  return `${date.getFullYear()}-${month}-${day}`;
}

function getMonthlyReportRanges(filters: ReportFilters) {
  const rangeEnd = filters.endDate
    ? new Date(`${filters.endDate}T00:00:00`)
    : new Date();
  const firstMonth = new Date(
    rangeEnd.getFullYear(),
    rangeEnd.getMonth() - 5,
    1,
  );
  const filterStart = filters.startDate
    ? new Date(`${filters.startDate}T00:00:00`)
    : null;
  const filterEnd = filters.endDate
    ? new Date(`${filters.endDate}T00:00:00`)
    : new Date();

  return Array.from({ length: 6 }, (_, index) => {
    const monthStart = new Date(
      firstMonth.getFullYear(),
      firstMonth.getMonth() + index,
      1,
    );
    const monthEnd = new Date(
      monthStart.getFullYear(),
      monthStart.getMonth() + 1,
      0,
    );
    const start = filterStart && filterStart > monthStart ? filterStart : monthStart;
    const end = filterEnd < monthEnd ? filterEnd : monthEnd;
    return start <= end
      ? {
          startDate: formatInputDate(start),
          endDate: formatInputDate(end),
          month: monthStart.toLocaleDateString(undefined, { month: "short" }),
        }
      : null;
  }).filter((range) => range !== null);
}

function getCandidateOptions(
  analyses: Awaited<ReturnType<typeof getATSResults>>["analyses"],
): CandidateOption[] {
  const options = new Map<string, CandidateOption>();
  for (const analysis of analyses) {
    const candidate = analysis.candidate;
    const id = typeof candidate === "string" ? candidate : candidate._id;
    if (!id || options.has(id)) continue;
    const label =
      typeof candidate === "string"
        ? `Candidate ${candidate.slice(-6)}`
        : candidate.fullName ?? candidate.email ?? `Candidate ${id.slice(-6)}`;
    options.set(id, { id, label });
  }
  return [...options.values()];
}

function MetricCard({
  label,
  value,
  description,
  tone = "blue",
}: {
  label: string;
  value: number | string;
  description: string;
  tone?: "blue" | "emerald" | "amber" | "violet" | "rose";
}) {
  const tones = {
    blue: "border-l-teal-800",
    emerald: "border-l-emerald-500",
    amber: "border-l-amber-500",
    violet: "border-l-violet-500",
    rose: "border-l-rose-500",
  };
  return (
    <article
      className={`rounded-xl border border-slate-200 border-l-4 ${tones[tone]} bg-white p-4 shadow-sm transition-shadow hover:shadow-md sm:p-5`}
    >
      <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </p>
      <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-950 sm:text-3xl">
        {typeof value === "number" ? value.toLocaleString() : value}
      </p>
      <p className="mt-1 text-[11px] leading-5 text-slate-500">{description}</p>
    </article>
  );
}

function ReportError({ message }: { message?: string }) {
  if (!message) return null;
  return (
    <p
      className="rounded-lg border border-rose-200 bg-rose-50 px-3 py-2 text-sm text-rose-800"
      role="alert"
    >
      {message}
    </p>
  );
}

function EmptyReport({ children }: { children: string }) {
  return (
    <p className="rounded-xl border border-dashed border-slate-300 px-4 py-10 text-center text-sm text-slate-500">
      {children}
    </p>
  );
}

function ScoreBandBar({
  strong,
  good,
  moderate,
  low,
}: {
  strong: number;
  good: number;
  moderate: number;
  low: number;
}) {
  const total = strong + good + moderate + low;
  if (!total) {
    return <span className="text-xs text-slate-500">No scored analyses</span>;
  }
  return (
    <div
      aria-label={`Strong ${strong}, good ${good}, moderate ${moderate}, low ${low}`}
      className="flex h-2.5 min-w-32 overflow-hidden rounded-full bg-slate-100"
      role="img"
    >
      {[
        ["strong_match", strong],
        ["good_match", good],
        ["moderate_match", moderate],
        ["low_match", low],
      ].map(([band, value]) => (
        <span
          className={bandColors[band as ATSScoreBand]}
          key={band}
          style={{ width: `${(Number(value) / total) * 100}%` }}
        />
      ))}
    </div>
  );
}

function SkillsTable({
  title,
  rows,
  total,
  tone,
}: {
  title: string;
  rows: Array<{ skill: string; applicationCount: number }>;
  total: number;
  tone: "success" | "warning" | "danger";
}) {
  const color =
    tone === "success"
      ? "bg-emerald-100 text-emerald-800"
      : tone === "warning"
        ? "bg-amber-100 text-amber-800"
        : "bg-rose-100 text-rose-800";
  return (
    <section className="overflow-hidden rounded-xl border border-slate-200 bg-white">
      <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
        <h3 className="font-semibold text-slate-900">{title}</h3>
        <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${color}`}>
          {total}
        </span>
      </div>
      {rows.length ? (
        <ul className="divide-y divide-slate-100">
          {rows.map((row) => (
            <li
              className="flex items-center justify-between gap-3 px-4 py-3 text-sm"
              key={row.skill}
            >
              <span className="min-w-0 truncate font-medium text-slate-800">
                {row.skill}
              </span>
              <span className="shrink-0 text-xs tabular-nums text-slate-500">
                {row.applicationCount} applications
              </span>
            </li>
          ))}
        </ul>
      ) : (
        <p className="px-4 py-8 text-center text-sm text-slate-500">
          No skill data for this filter.
        </p>
      )}
    </section>
  );
}

function PaginationFooter({
  page,
  totalPages,
  onChange,
}: {
  page: number;
  totalPages: number;
  onChange: (page: number) => void;
}) {
  if (totalPages <= 1) return null;
  return (
    <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-5">
      <p className="text-xs text-slate-500">
        Page {page} of {totalPages}
      </p>
      <Pagination
        currentPage={page}
        onPageChange={onChange}
        totalPages={totalPages}
      />
    </div>
  );
}

export function RecruitmentReportsDashboard() {
  const { isAuthenticated, isVerifying, user, hasPermission } = useAuth("admin");
  const isSuperAdmin = user?.role === "super_admin";
  const canExportReports = hasPermission("reports.export");
  const isReady = isAuthenticated && !isVerifying;
  const [draftFilters, setDraftFilters] = useState<ReportFilters>(emptyFilters);
  const [appliedFilters, setAppliedFilters] =
    useState<ReportFilters>(emptyFilters);
  const [reportPage, setReportPage] = useState(1);
  const [activeReport, setActiveReport] =
    useState<(typeof reportTabs)[number]["id"]>("jobs");
  const [reportData, setReportData] = useState<ApiReports | null>(null);
  const [trendData, setTrendData] = useState<
    Array<{ month: string; applications: number; hires: number }> | null
  >(null);
  const [distribution, setDistribution] =
    useState<ATSDistributionReport | null>(null);
  const [analysisStatusCounts, setAnalysisStatusCounts] = useState<
    Record<ATSProcessingStatus, number> | null
  >(null);
  const [jobsReport, setJobsReport] = useState<ATSJobReportResponse | null>(
    null,
  );
  const [skillsReport, setSkillsReport] = useState<ATSSkillsReport | null>(
    null,
  );
  const [recruitersReport, setRecruitersReport] =
    useState<ATSRecruiterReportResponse | null>(null);
  const [candidateReport, setCandidateReport] =
    useState<ATSCandidateReport | null>(null);
  const [candidateOptions, setCandidateOptions] = useState<CandidateOption[]>(
    [],
  );
  const [candidateIdDraft, setCandidateIdDraft] = useState("");
  const [candidateIdManual, setCandidateIdManual] = useState("");
  const [candidateId, setCandidateId] = useState("");
  const [reportErrors, setReportErrors] = useState<Record<string, string>>({});
  const [isReportLoading, setIsReportLoading] = useState(true);
  const [feedback, setFeedback] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [exportType, setExportType] = useState<ATSReportType>("distribution");
  const [exportFormat, setExportFormat] = useState<"csv" | "xlsx">("xlsx");
  const [recruitmentExportType, setRecruitmentExportType] =
    useState<RecruitmentExportType>("summary");
  const [recruitmentExportFormat, setRecruitmentExportFormat] =
    useState<"csv" | "xlsx">("csv");

  const jobFetcher = useCallback(() => getJobs(), []);
  const selectorFetcher = useCallback(async (): Promise<ReportSelectors> => {
    const [recruiters, clients] = await Promise.all([
      getRecruiters(),
      getClients(),
    ]);
    return { recruiters, clients };
  }, []);
  const {
    data: jobs,
    isLoading: areJobsLoading,
    error: jobsError,
  } = useAsyncData<ApiJob[]>(jobFetcher, isReady);
  const {
    data: selectors,
    isLoading: areSelectorsLoading,
    error: selectorsError,
  } = useAsyncData<ReportSelectors>(selectorFetcher, isReady && isSuperAdmin);

  const dateRangeError =
    draftFilters.startDate &&
    draftFilters.endDate &&
    draftFilters.endDate < draftFilters.startDate
      ? "End date must be on or after the start date."
      : "";

  const updateFilter = (key: keyof ReportFilters, value: string) => {
    setDraftFilters((current) => ({ ...current, [key]: value }));
  };

  const filtersForCurrentRole = useCallback(
    (filters: ReportFilters): ReportFilters => ({
      ...filters,
      recruiterId: isSuperAdmin ? filters.recruiterId : "",
      clientId: isSuperAdmin ? filters.clientId : "",
    }),
    [isSuperAdmin],
  );

  useEffect(() => {
    if (!isReady) return;

    let active = true;
    const filters = filtersForCurrentRole(appliedFilters);
    const atsFilters = toATSFilters(filters, reportPage);
    const trendRanges = getMonthlyReportRanges(filters);
    const candidateRequest = candidateId
      ? getATSCandidateReport(candidateId, atsFilters)
      : Promise.resolve(null);
    const errors: Record<string, string> = {};

    async function settle<T>(key: string, request: Promise<T>): Promise<T | null> {
      try {
        return await request;
      } catch (error: unknown) {
        errors[key] = displayError(error);
        return null;
      }
    }

    async function loadReports() {
      const [
        recruitment,
        atsDistribution,
        analysisStatuses,
        jobsData,
        skillsData,
        recruiterData,
        candidates,
        candidateData,
        monthlyReports,
      ] = await Promise.all([
        settle("recruitment", getReports(toReportQuery(filters))),
        settle("distribution", getATSDistribution(atsFilters)),
        settle(
          "analysisStatuses",
          Promise.all(
            atsProcessingStatuses.map(async (status) => {
              const results = await getATSResults({
                page: 1,
                limit: 1,
                jobId: filters.jobId || undefined,
                startDate: filters.startDate || undefined,
                endDate: filters.endDate || undefined,
                status,
              });
              return [status, results.pagination.total] as const;
            }),
          ),
        ),
        settle("jobs", getATSJobsReport(atsFilters)),
        settle("skills", getATSSkillsReport(atsFilters)),
        settle("recruiters", getATSRecruiterReport(atsFilters)),
        settle(
          "candidateOptions",
          getATSResults({
            page: 1,
            limit: candidateOptionLimit,
            jobId: filters.jobId || undefined,
            startDate: filters.startDate || undefined,
            endDate: filters.endDate || undefined,
          }),
        ),
        settle("candidate", candidateRequest),
        settle(
          "trend",
          Promise.all(
            trendRanges.map(({ startDate, endDate }) =>
              getReports(
                toReportQuery({ ...filters, startDate, endDate }),
              ),
            ),
          ),
        ),
      ]);
      if (!active) return;
      setReportData(recruitment);
      setTrendData(
        monthlyReports
          ? monthlyReports.map((report, index) => ({
              month: trendRanges[index].month,
              applications: report.dashboardMetrics.totalApplications,
              hires: report.dashboardMetrics.statusCounts.hired ?? 0,
            }))
          : null,
      );
      setDistribution(atsDistribution);
      setAnalysisStatusCounts(
        analysisStatuses
          ? Object.fromEntries(analysisStatuses) as Record<
              ATSProcessingStatus,
              number
            >
          : null,
      );
      setJobsReport(jobsData);
      setSkillsReport(skillsData);
      setRecruitersReport(recruiterData);
      setCandidateOptions(candidates ? getCandidateOptions(candidates.analyses) : []);
      setCandidateReport(candidateData);
      setReportErrors(errors);
      setIsReportLoading(false);
    }

    void loadReports();
    return () => {
      active = false;
    };
  }, [appliedFilters, candidateId, filtersForCurrentRole, isReady, reportPage]);

  const jobOptions = useMemo(
    () =>
      (jobs ?? []).map((job) => ({
        id: job._id,
        label: `${job.jobId} · ${job.jobTitle}`,
      })),
    [jobs],
  );
  const recruiterOptions = useMemo(
    () =>
      (selectors?.recruiters ?? [])
        .map((recruiter) => ({
          id: recruiter._id ?? recruiter.id ?? "",
          label: recruiter.email
            ? `${recruiter.name} (${recruiter.email})`
            : recruiter.name,
        }))
        .filter((recruiter) => recruiter.id),
    [selectors?.recruiters],
  );
  const clientOptions = useMemo(
    () =>
      (selectors?.clients ?? []).map((client) => ({
        id: client._id,
        label: client.companyName,
      })),
    [selectors?.clients],
  );
  const jobsInScope = useMemo(
    () =>
      (jobs ?? []).filter((job) => {
        if (appliedFilters.jobId && job._id !== appliedFilters.jobId) {
          return false;
        }
        if (
          appliedFilters.clientId &&
          relationId(job.client) !== appliedFilters.clientId
        ) {
          return false;
        }
        if (
          appliedFilters.recruiterId &&
          relationId(job.recruiterOwner) !== appliedFilters.recruiterId
        ) {
          return false;
        }
        return true;
      }),
    [appliedFilters, jobs],
  );
  const jobMap = useMemo(
    () => new Map(jobsInScope.map((job) => [job.jobId, job])),
    [jobsInScope],
  );
  const clientReportRows = useMemo(() => {
    const grouped = new Map<string, ClientReportRow>();
    for (const row of reportData?.jdWiseReport ?? []) {
      const job = jobMap.get(row.jobId);
      if (!job) continue;
      const id = relationId(job.client);
      const clientLabel =
        typeof job.client === "string"
          ? clientOptions.find((client) => client.id === id)?.label ??
            (id ? `Client ${id.slice(-6)}` : "Unassigned client")
          : job.client.companyName;
      const clientRow = grouped.get(id || clientLabel) ?? {
        id: id || clientLabel,
        name: clientLabel,
        jobs: 0,
        applications: 0,
        submittedToClient: 0,
        clientApproved: 0,
        clientRejected: 0,
      };
      clientRow.jobs += 1;
      clientRow.applications += row.totalApplications;
      clientRow.submittedToClient +=
        row.statusCounts.submitted_to_client ?? 0;
      clientRow.clientApproved += row.statusCounts.client_approved ?? 0;
      clientRow.clientRejected += row.statusCounts.client_rejected ?? 0;
      grouped.set(clientRow.id, clientRow);
    }
    return [...grouped.values()].sort((left, right) =>
      left.name.localeCompare(right.name),
    );
  }, [clientOptions, jobMap, reportData?.jdWiseReport]);
  const jdSummaryRows = useMemo(
    () =>
      (reportData?.jdWiseReport ?? []).map((row) => {
        const job = jobMap.get(row.jobId);
        const atsJob = jobsReport?.rows.find(
          (report) => report.jobId === row.jobId,
        );
        const shortlistedPlus = [
          "shortlisted",
          "technical_screening",
          "interview_scheduled",
          "selected",
          "submitted_to_client",
          "client_approved",
          "hired",
        ].reduce(
          (total, status) => total + (row.statusCounts[status] ?? 0),
          0,
        );
        const client =
          typeof job?.client === "string"
            ? clientOptions.find(
                (option) => option.id === relationId(job.client),
              )?.label
            : job?.client.companyName;
        return {
          ...row,
          client: client ?? "Client unavailable",
          shortlistedPlus,
          hires: row.statusCounts.hired ?? 0,
          averageATS: atsJob?.averageScore,
        };
      }),
    [clientOptions, jobMap, jobsReport?.rows, reportData?.jdWiseReport],
  );
  const recruiterSummaryRows = useMemo(
    () =>
      (reportData?.recruiterReport ?? []).map((recruiter) => {
        const recruiterJobs = jobsInScope.filter(
          (job) => relationId(job.recruiterOwner) === recruiter.recruiterId,
        );
        const interviews = recruiterJobs.reduce((total, job) => {
          const jobReport = reportData?.jdWiseReport.find(
            (row) => row.jobId === job.jobId,
          );
          return (
            total +
            (jobReport?.statusCounts.technical_screening ?? 0) +
            (jobReport?.statusCounts.interview_scheduled ?? 0)
          );
        }, 0);
        const hires = recruiterJobs.reduce((total, job) => {
          const jobReport = reportData?.jdWiseReport.find(
            (row) => row.jobId === job.jobId,
          );
          return total + (jobReport?.statusCounts.hired ?? 0);
        }, 0);
        const atsRecruiter = recruitersReport?.rows.find(
          (row) => row.recruiterId === recruiter.recruiterId,
        );
        return { ...recruiter, interviews, hires, averageATS: atsRecruiter?.averageScore };
      }),
    [jobsInScope, recruitersReport?.rows, reportData],
  );
  const clientHiringData = useMemo(
    () =>
      clientReportRows.map((client) => ({
        client:
          client.name.length > 16
            ? `${client.name.slice(0, 14)}…`
            : client.name,
        applications: client.applications,
        hires:
          reportData?.jdWiseReport.reduce((total, row) => {
            const job = jobMap.get(row.jobId);
            return relationId(job?.client) === client.id
              ? total + (row.statusCounts.hired ?? 0)
              : total;
          }, 0) ?? 0,
      })),
    [clientReportRows, jobMap, reportData?.jdWiseReport],
  );
  const overviewMetrics = reportData?.dashboardMetrics;
  const interviewCount =
    (overviewMetrics?.statusCounts.technical_screening ?? 0) +
    (overviewMetrics?.statusCounts.interview_scheduled ?? 0);
  const hiringFunnelData = [
    { stage: "Applied", candidates: overviewMetrics?.statusCounts.new_application ?? 0 },
    { stage: "Screened", candidates: overviewMetrics?.statusCounts.resume_under_review ?? 0 },
    { stage: "Shortlisted", candidates: overviewMetrics?.statusCounts.shortlisted ?? 0 },
    {
      stage: "Interview",
      candidates: interviewCount,
    },
    { stage: "Selected", candidates: overviewMetrics?.statusCounts.selected ?? 0 },
    { stage: "Hired", candidates: overviewMetrics?.statusCounts.hired ?? 0 },
  ];

  function applyFilters() {
    if (dateRangeError) return;
    setIsReportLoading(true);
    setReportPage(1);
    setAppliedFilters({ ...filtersForCurrentRole(draftFilters) });
  }

  function clearFilters() {
    setDraftFilters(emptyFilters);
    setIsReportLoading(true);
    setReportPage(1);
    setAppliedFilters({ ...emptyFilters });
    setCandidateId("");
    setCandidateIdDraft("");
    setCandidateIdManual("");
  }

  function selectReport(report: (typeof reportTabs)[number]["id"]) {
    setActiveReport(report);
    setReportPage(1);
  }

  function runCandidateReport() {
    const selectedCandidate =
      candidateIdManual.trim() || candidateIdDraft.trim();
    if (!selectedCandidate) {
      setReportErrors((current) => ({
        ...current,
        candidate: "Select a candidate or enter a candidate record ID.",
      }));
      return;
    }
    setIsReportLoading(true);
    setReportPage(1);
    setCandidateId(selectedCandidate);
    setReportErrors((current) =>
      Object.fromEntries(
        Object.entries(current).filter(([key]) => key !== "candidate"),
      ),
    );
  }

  async function downloadATSReport() {
    setFeedback("");
    setIsExporting(true);
    try {
      const reportFilters = toATSFilters(
        filtersForCurrentRole(appliedFilters),
        1,
      );
      const result = await exportATSReport(
        exportType,
        { ...reportFilters, limit: 1000 },
        exportFormat,
        exportType === "candidate" ? candidateId : undefined,
      );
      const href = URL.createObjectURL(result.blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = result.fileName;
      link.click();
      URL.revokeObjectURL(href);
    } catch (error: unknown) {
      setFeedback(displayError(error));
    } finally {
      setIsExporting(false);
    }
  }

  async function downloadRecruitmentReport(
    type: RecruitmentExportType = recruitmentExportType,
    format: "csv" | "xlsx" = recruitmentExportFormat,
  ) {
    setFeedback("");
    setIsExporting(true);
    try {
      const blob = await exportReports({
        ...toReportQuery(filtersForCurrentRole(appliedFilters)),
        type,
        format,
      });
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = `adp-${type}-report.${format}`;
      link.click();
      URL.revokeObjectURL(href);
    } catch (error: unknown) {
      setFeedback(displayError(error));
    } finally {
      setIsExporting(false);
    }
  }

  if (isVerifying) {
    return <LoadingSpinner label="Checking report access..." />;
  }
  if (!isAuthenticated) {
    return (
      <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 xl:px-8">
        <section className="rounded-2xl border border-amber-200 bg-amber-50 p-5 sm:p-6">
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-amber-800">
            Recruitment analytics
          </p>
          <h1 className="mt-2 text-2xl font-semibold text-slate-950">
            Sign in required
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-700">
            Sign in to load Recruitment Admin reports from the reporting APIs.
          </p>
          <Link
            className="mt-4 inline-flex min-h-10 items-center rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white transition hover:bg-blue-800"
            href="/admin/login"
          >
            Sign in to Recruitment Admin
          </Link>
        </section>
      </main>
    );
  }

  const candidateExportReady =
    exportType !== "candidate" || Boolean(candidateId);

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 xl:px-8">
      <header className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-teal-800">
            Recruitment analytics
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
            Reports Dashboard
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 sm:text-base">
            Track hiring activity, JD-wise conversion, pipeline outcomes, and
            recruiter performance.
          </p>
        </div>
        <span className="rounded-full border border-teal-100 bg-teal-50 px-3 py-1.5 text-xs font-semibold text-teal-900">
          Live report data
        </span>
      </header>

      <section
        aria-label="Report filters"
        className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h2 className="font-semibold text-slate-950">Report Filters</h2>
            <p className="mt-1 text-xs text-slate-500">
              Date range filters application-based metrics and ATS analyses;
              job, recruiter, and client filters scope their supported reports.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <button
              className="min-h-10 rounded-lg bg-teal-800 px-4 text-sm font-semibold text-white transition hover:bg-teal-900 disabled:opacity-50"
              disabled={Boolean(dateRangeError) || isReportLoading}
              onClick={applyFilters}
              type="button"
            >
              {isReportLoading ? "Refreshing..." : "Apply filters"}
            </button>
            <button
              className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
              disabled={isReportLoading}
              onClick={clearFilters}
              type="button"
            >
              Reset
            </button>
          </div>
        </div>
        <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
          <label className="text-xs font-semibold text-slate-600" htmlFor="report-start-date">
            Start date
            <input
              className={inputClassName}
              id="report-start-date"
              max={draftFilters.endDate || undefined}
              onChange={(event) =>
                updateFilter("startDate", event.currentTarget.value)
              }
              type="date"
              value={draftFilters.startDate}
            />
          </label>
          <label className="text-xs font-semibold text-slate-600" htmlFor="report-end-date">
            End date
            <input
              aria-describedby={
                dateRangeError ? "report-date-range-error" : undefined
              }
              className={inputClassName}
              id="report-end-date"
              min={draftFilters.startDate || undefined}
              onChange={(event) =>
                updateFilter("endDate", event.currentTarget.value)
              }
              type="date"
              value={draftFilters.endDate}
            />
          </label>
          {isSuperAdmin && (
            <label className="text-xs font-semibold text-slate-600" htmlFor="report-recruiter">
              Recruiter
              <select
                className={inputClassName}
                disabled={areSelectorsLoading || Boolean(selectorsError)}
                id="report-recruiter"
                onChange={(event) =>
                  updateFilter("recruiterId", event.currentTarget.value)
                }
                value={draftFilters.recruiterId}
              >
                <option value="">
                  {areSelectorsLoading ? "Loading recruiters..." : "All recruiters"}
                </option>
                {recruiterOptions.map((recruiter) => (
                  <option key={recruiter.id} value={recruiter.id}>
                    {recruiter.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          {isSuperAdmin && (
            <label className="text-xs font-semibold text-slate-600" htmlFor="report-client">
              Client
              <select
                className={inputClassName}
                disabled={areSelectorsLoading || Boolean(selectorsError)}
                id="report-client"
                onChange={(event) =>
                  updateFilter("clientId", event.currentTarget.value)
                }
                value={draftFilters.clientId}
              >
                <option value="">
                  {areSelectorsLoading ? "Loading clients..." : "All clients"}
                </option>
                {clientOptions.map((client) => (
                  <option key={client.id} value={client.id}>
                    {client.label}
                  </option>
                ))}
              </select>
            </label>
          )}
          <label className="text-xs font-semibold text-slate-600" htmlFor="report-job">
            Job
            <select
              className={inputClassName}
              disabled={areJobsLoading || Boolean(jobsError)}
              id="report-job"
              onChange={(event) =>
                updateFilter("jobId", event.currentTarget.value)
              }
              value={draftFilters.jobId}
            >
              <option value="">
                {areJobsLoading ? "Loading jobs..." : "All jobs"}
              </option>
              {jobOptions.map((job) => (
                <option key={job.id} value={job.id}>
                  {job.label}
                </option>
              ))}
            </select>
          </label>
        </div>
        {dateRangeError && (
          <p
            className="mt-3 text-sm text-rose-700"
            id="report-date-range-error"
            role="alert"
          >
            {dateRangeError}
          </p>
        )}
        {jobsError && (
          <p className="mt-3 text-sm text-rose-700" role="alert">
            Unable to load jobs: {jobsError}
          </p>
        )}
        {isSuperAdmin && selectorsError && (
          <p className="mt-3 text-sm text-rose-700" role="alert">
            Unable to load recruiter and client filters: {selectorsError}
          </p>
        )}
        <p className="mt-3 text-xs text-slate-500" aria-live="polite">
          {overviewMetrics
            ? `Showing ${overviewMetrics.totalApplications.toLocaleString()} applications in the selected report scope.`
            : "Application count will appear when report data loads."}
        </p>
      </section>

      {isReportLoading && !overviewMetrics ? (
        <div className="mt-6">
          <LoadingSpinner label="Loading executive report data..." />
        </div>
      ) : (
        <>
          <section aria-labelledby="executive-kpi-heading" className="mt-6">
            <div className="mb-3 flex flex-wrap items-end justify-between gap-2">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-teal-800">
                  Recruitment analytics
                </p>
                <h2
                  className="mt-1 text-lg font-semibold text-slate-950"
                  id="executive-kpi-heading"
                >
                  Recruitment at a glance
                </h2>
              </div>
              {isReportLoading && (
                <span className="text-xs text-slate-500">
                  Refreshing report data…
                </span>
              )}
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
              <MetricCard
                description="Applications in the selected report scope"
                label="Applications"
                tone="blue"
                value={overviewMetrics?.totalApplications ?? "—"}
              />
              <MetricCard
                description="Applications with hired status"
                label="Hires"
                tone="emerald"
                value={overviewMetrics?.statusCounts.hired ?? "—"}
              />
              <MetricCard
                description="Technical screening or interview stage"
                label="Interviews"
                tone="violet"
                value={overviewMetrics ? interviewCount : "—"}
              />
              <MetricCard
                description={`${distribution?.total ?? "—"} completed ATS analyses`}
                label="Average ATS score"
                tone="amber"
                value={
                  distribution?.averageScore === null ||
                  distribution?.averageScore === undefined ||
                  !distribution.total
                    ? "—"
                    : `${Math.round(distribution.averageScore)}%`
                }
              />
            </div>
            <div className="mt-3 grid gap-3 lg:grid-cols-2">
              <ReportError message={reportErrors.recruitment} />
              <ReportError message={reportErrors.distribution} />
            </div>
          </section>

          <section
            aria-label="Recruitment charts"
            className="mt-5 grid gap-4 xl:grid-cols-2"
          >
            <section
              aria-labelledby="hiring-funnel-heading"
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
            >
              <h2
                className="text-base font-semibold text-slate-950"
                id="hiring-funnel-heading"
              >
                Hiring Funnel
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Current application counts by recruitment stage
              </p>
              <ReportError message={reportErrors.recruitment} />
              {overviewMetrics ? (
                <div className="mt-4 h-[280px] w-full">
                  <ResponsiveContainer height="100%" width="100%">
                    <BarChart
                      data={hiringFunnelData}
                      layout="vertical"
                      margin={{ top: 4, right: 12, bottom: 4, left: 0 }}
                    >
                      <CartesianGrid
                        horizontal={false}
                        stroke="#e9eef1"
                        strokeDasharray="3 3"
                      />
                      <XAxis
                        axisLine={false}
                        tickLine={false}
                        type="number"
                        tick={{ fill: "#64748b", fontSize: 11 }}
                      />
                      <YAxis
                        axisLine={false}
                        dataKey="stage"
                        tick={{ fill: "#64748b", fontSize: 11 }}
                        tickLine={false}
                        type="category"
                        width={86}
                      />
                      <Tooltip
                        cursor={{ fill: "#f1f5f9" }}
                        formatter={(value) => [value, "Applications"]}
                      />
                      <Bar
                        barSize={22}
                        dataKey="candidates"
                        fill="#145566"
                        name="Applications"
                        radius={[0, 6, 6, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyReport>Application-stage data is unavailable.</EmptyReport>
              )}
              <p className="mt-2 text-[11px] leading-5 text-slate-500">
                Stage counts reflect current status, not cumulative transitions.
              </p>
            </section>

            <section
              aria-labelledby="applications-trend-heading"
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
            >
              <h2
                className="text-base font-semibold text-slate-950"
                id="applications-trend-heading"
              >
                Applications Trend
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Applications and current hires for the latest six months in
                this report scope
              </p>
              <ReportError message={reportErrors.trend} />
              {trendData?.length ? (
                <div className="mt-4 h-[280px] w-full">
                  <ResponsiveContainer height="100%" width="100%">
                    <LineChart
                      data={trendData}
                      margin={{ top: 8, right: 12, bottom: 4, left: -18 }}
                    >
                      <CartesianGrid
                        stroke="#e9eef1"
                        strokeDasharray="3 3"
                        vertical={false}
                      />
                      <XAxis
                        axisLine={false}
                        dataKey="month"
                        tick={{ fill: "#64748b", fontSize: 11 }}
                        tickLine={false}
                      />
                      <YAxis
                        allowDecimals={false}
                        axisLine={false}
                        tick={{ fill: "#64748b", fontSize: 11 }}
                        tickLine={false}
                      />
                      <Tooltip />
                      <Legend
                        iconType="circle"
                        wrapperStyle={{ fontSize: "12px", paddingTop: "8px" }}
                      />
                      <Line
                        activeDot={{ r: 5 }}
                        dataKey="applications"
                        name="Applications"
                        stroke="#145566"
                        strokeWidth={2.5}
                        type="monotone"
                      />
                      <Line
                        activeDot={{ r: 5 }}
                        dataKey="hires"
                        name="Hires"
                        stroke="#7eaebb"
                        strokeWidth={2.5}
                        type="monotone"
                      />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyReport>
                  {reportErrors.trend
                    ? "Monthly trend data could not be loaded."
                    : isReportLoading
                      ? "Loading monthly trend data..."
                      : "No monthly trend data matches this report scope."}
                </EmptyReport>
              )}
              <p className="mt-2 text-[11px] leading-5 text-slate-500">
                Hires are grouped by application date because the report API
                does not provide a separate hire date.
              </p>
            </section>
          </section>

          <section
            aria-labelledby="job-report-heading"
            className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <div className="mb-4">
              <p className="text-xs font-bold uppercase tracking-wide text-teal-800">
                Job performance
              </p>
              <h2
                className="mt-1 text-lg font-semibold text-slate-950"
                id="job-report-heading"
              >
                JD-wise Recruitment Report
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Applications, shortlist progression, hires, and average ATS
                score grouped by job ID.
              </p>
            </div>
            <ReportError message={jobsError ?? reportErrors.recruitment} />
            {jdSummaryRows.length ? (
              <>
                <div className="space-y-3 md:hidden">
                  {jdSummaryRows.map((row) => (
                    <article
                      className="rounded-xl border border-slate-200 p-4"
                      key={row.jobId}
                    >
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="font-semibold text-slate-900">{row.jobId}</p>
                          <p className="mt-1 text-sm text-slate-700">{row.jobTitle}</p>
                          <p className="mt-0.5 text-xs text-slate-500">{row.client}</p>
                        </div>
                        <span className="shrink-0 font-semibold tabular-nums text-slate-950">
                          {row.totalApplications}
                        </span>
                      </div>
                      <p className="mt-3 text-xs text-slate-600">
                        Shortlisted+ {row.shortlistedPlus} · Hires {row.hires} ·
                        {" "}Avg. ATS{" "}
                        {row.averageATS === undefined
                          ? "—"
                          : formatPercent(row.averageATS)}
                      </p>
                    </article>
                  ))}
                </div>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[800px] text-left text-sm">
                    <thead className="text-[11px] uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Job ID</th>
                        <th className="px-4 py-3">Role &amp; Client</th>
                        <th className="px-4 py-3">Applications</th>
                        <th className="px-4 py-3">Shortlisted+</th>
                        <th className="px-4 py-3">Hires</th>
                        <th className="px-4 py-3">Avg. ATS</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {jdSummaryRows.map((row) => (
                        <tr key={row.jobId}>
                          <td className="px-4 py-3 font-semibold text-teal-900">
                            {row.jobId}
                          </td>
                          <td className="px-4 py-3">
                            <p className="font-medium text-slate-900">{row.jobTitle}</p>
                            <p className="mt-0.5 text-xs text-slate-500">{row.client}</p>
                          </td>
                          <td className="px-4 py-3 tabular-nums">{row.totalApplications}</td>
                          <td className="px-4 py-3 tabular-nums">{row.shortlistedPlus}</td>
                          <td className="px-4 py-3 font-semibold tabular-nums text-emerald-700">
                            {row.hires}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {row.averageATS === undefined
                              ? "—"
                              : formatPercent(row.averageATS)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              !reportErrors.recruitment &&
              !jobsError && (
                <EmptyReport>
                  {isReportLoading
                    ? "Loading job reports..."
                    : "No jobs or application counts match the selected scope."}
                </EmptyReport>
              )
            )}
            <div className="mt-5 border-t border-slate-100 pt-4">
              <h3 className="mb-3 text-sm font-semibold text-slate-800">
                Job inventory
              </h3>
              <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
                <MetricCard
                  description="Jobs in the selected access and filter scope"
                  label="Total jobs"
                  value={overviewMetrics?.totalJobs ?? "—"}
                />
                <MetricCard
                  description="Jobs with publication enabled"
                  label="Published"
                  tone="emerald"
                  value={jobs ? jobsInScope.filter((job) => job.isPublished).length : "—"}
                />
                <MetricCard
                  description="Jobs with draft status"
                  label="Draft"
                  tone="amber"
                  value={jobs ? jobsInScope.filter((job) => job.status === "draft").length : "—"}
                />
                <MetricCard
                  description="Jobs with closed status"
                  label="Closed"
                  tone="rose"
                  value={jobs ? jobsInScope.filter((job) => job.status === "closed").length : "—"}
                />
              </div>
            </div>
          </section>

          <section
            aria-labelledby="application-report-heading"
            className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <div className="mb-4">
              <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
                Application Reports
              </p>
              <h2
                className="mt-1 text-lg font-semibold text-slate-950"
                id="application-report-heading"
              >
                Application volume and status breakdown
              </h2>
            </div>
            <div className="grid grid-cols-2 gap-3 xl:grid-cols-4">
              <MetricCard
                description="Applications in the selected report scope"
                label="Total applications"
                value={overviewMetrics?.totalApplications ?? "—"}
              />
              <MetricCard
                description="Applications in the shortlisted status"
                label="Shortlisted"
                tone="emerald"
                value={overviewMetrics?.statusCounts.shortlisted ?? "—"}
              />
              <MetricCard
                description="Applications in the rejected status"
                label="Rejected"
                tone="rose"
                value={overviewMetrics?.statusCounts.rejected ?? "—"}
              />
              <MetricCard
                description="The backend has no pending application status or definition."
                label="Pending"
                tone="amber"
                value="Not defined"
              />
            </div>
            <div className="mt-4">
              <ReportError message={reportErrors.recruitment} />
              <h3 className="mb-3 text-sm font-semibold text-slate-900">
                Application statuses returned by the API
              </h3>
              {overviewMetrics ? (
                <ul className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
                  {Object.entries(overviewMetrics.statusCounts).map(
                    ([status, count]) => {
                      const percentage = overviewMetrics.totalApplications
                        ? Math.round(
                            (count / overviewMetrics.totalApplications) * 100,
                          )
                        : 0;
                      return (
                        <li
                          className="rounded-lg border border-slate-100 p-3"
                          key={status}
                        >
                          <div className="flex items-center justify-between gap-3 text-xs">
                            <span className="font-medium text-slate-700">
                              {applicationStatusLabel(status)}
                            </span>
                            <span className="tabular-nums text-slate-600">
                              {count} · {percentage}%
                            </span>
                          </div>
                          <div
                            aria-label={`${applicationStatusLabel(status)}: ${percentage}%`}
                            aria-valuemax={100}
                            aria-valuemin={0}
                            aria-valuenow={percentage}
                            className="mt-2 h-2 overflow-hidden rounded-full bg-slate-100"
                            role="progressbar"
                          >
                            <div
                              className="h-full rounded-full bg-blue-600"
                              style={{ width: `${percentage}%` }}
                            />
                          </div>
                        </li>
                      );
                    },
                  )}
                </ul>
              ) : (
                !reportErrors.recruitment && (
                  <EmptyReport>
                    {isReportLoading
                      ? "Loading application status counts..."
                      : "Application status counts are unavailable."}
                  </EmptyReport>
                )
              )}
            </div>
          </section>

          <section
            aria-labelledby="candidate-report-heading"
            className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <div className="mb-4">
              <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
                Candidate Reports
              </p>
              <h2
                className="mt-1 text-lg font-semibold text-slate-950"
                id="candidate-report-heading"
              >
                Candidate profiles and application distribution
              </h2>
            </div>
            <div className="grid gap-4 lg:grid-cols-[minmax(12rem,0.65fr)_minmax(0,1.35fr)]">
              <MetricCard
                description="Distinct candidates with applications in the selected scope"
                label="Candidates"
                tone="violet"
                value={overviewMetrics?.totalCandidates ?? "—"}
              />
              <div className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h3 className="font-semibold text-slate-900">
                  Candidate profile availability
                </h3>
                <p className="mt-2 text-sm leading-6 text-slate-600">
                  Candidate profile fields, application count, and latest
                  application status are available through the existing
                  candidates CSV/XLSX export. The backend does not expose a
                  paginated Admin candidate-profile report endpoint.
                </p>
                <p className="mt-2 text-xs leading-5 text-slate-500">
                  Candidate-specific ATS analysis history is available in the
                  Candidate ATS report under ATS Reports.
                </p>
                <ReportError message={reportErrors.recruitment} />
              </div>
            </div>
          </section>

          <section
            aria-label="Recruiter and client performance"
            className="mt-5 grid gap-4 xl:grid-cols-[minmax(0,1.3fr)_minmax(18rem,0.7fr)]"
          >
            <section
              aria-labelledby="recruiter-report-heading"
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
            >
              <p className="text-xs font-bold uppercase tracking-wide text-teal-800">
                Recruiter performance
              </p>
              <h2
                className="mt-1 text-lg font-semibold text-slate-950"
                id="recruiter-report-heading"
              >
                Recruitment activity by recruiter
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Applications, interview-stage candidates, hires, and average ATS
                score.
              </p>
              <ReportError message={reportErrors.recruitment} />
              {recruiterSummaryRows.length ? (
                <>
                  <div className="mt-4 space-y-3 md:hidden">
                    {recruiterSummaryRows.map((recruiter) => (
                      <article
                        className="rounded-xl border border-slate-200 p-4"
                        key={recruiter.recruiterId}
                      >
                        <h3 className="font-semibold text-slate-900">
                          {recruiter.recruiterName}
                        </h3>
                        <p className="mt-1 text-xs text-slate-600">
                          {recruiter.totalApplications} applications ·{" "}
                          {recruiter.interviews} interviews · {recruiter.hires} hires
                        </p>
                        <p className="mt-2 text-xs text-slate-500">
                          Avg. ATS{" "}
                          {recruiter.averageATS === undefined
                            ? "—"
                            : formatPercent(recruiter.averageATS)}
                        </p>
                      </article>
                    ))}
                  </div>
                  <div className="mt-4 hidden overflow-x-auto md:block">
                    <table className="w-full min-w-[620px] text-left text-sm">
                      <thead className="text-[11px] uppercase tracking-wide text-slate-500">
                        <tr>
                          <th className="px-3 py-3">Recruiter</th>
                          <th className="px-3 py-3">Applications</th>
                          <th className="px-3 py-3">Interviews</th>
                          <th className="px-3 py-3">Hires</th>
                          <th className="px-3 py-3">Avg. ATS</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-slate-100">
                        {recruiterSummaryRows.map((recruiter) => (
                          <tr key={recruiter.recruiterId}>
                            <td className="px-3 py-3 font-medium text-slate-900">
                              {recruiter.recruiterName}
                            </td>
                            <td className="px-3 py-3 tabular-nums">
                              {recruiter.totalApplications}
                            </td>
                            <td className="px-3 py-3 tabular-nums">
                              {recruiter.interviews}
                            </td>
                            <td className="px-3 py-3 font-semibold tabular-nums text-emerald-700">
                              {recruiter.hires}
                            </td>
                            <td className="px-3 py-3 tabular-nums">
                              {recruiter.averageATS === undefined
                                ? "—"
                                : formatPercent(recruiter.averageATS)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                </>
              ) : (
                !reportErrors.recruitment && (
                  <EmptyReport>
                    {isReportLoading
                      ? "Loading recruiter activity..."
                      : "No recruiter activity matches the selected scope."}
                  </EmptyReport>
                )
              )}
            </section>

            <section
              aria-labelledby="client-hiring-heading"
              className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
            >
              <h2
                className="text-base font-semibold text-slate-950"
                id="client-hiring-heading"
              >
                Client-wise Hiring
              </h2>
              <p className="mt-1 text-xs text-slate-500">
                Application volume and hires by client
              </p>
              {clientHiringData.length ? (
                <div className="mt-4 h-[280px] w-full">
                  <ResponsiveContainer height="100%" width="100%">
                    <BarChart
                      data={clientHiringData}
                      layout="vertical"
                      margin={{ top: 4, right: 12, bottom: 4, left: 0 }}
                    >
                      <CartesianGrid
                        horizontal={false}
                        stroke="#e9eef1"
                        strokeDasharray="3 3"
                      />
                      <XAxis
                        axisLine={false}
                        tick={{ fill: "#64748b", fontSize: 11 }}
                        tickLine={false}
                        type="number"
                      />
                      <YAxis
                        axisLine={false}
                        dataKey="client"
                        tick={{ fill: "#64748b", fontSize: 10 }}
                        tickLine={false}
                        type="category"
                        width={96}
                      />
                      <Tooltip />
                      <Legend
                        iconType="circle"
                        wrapperStyle={{ fontSize: "11px", paddingTop: "8px" }}
                      />
                      <Bar
                        barSize={14}
                        dataKey="applications"
                        fill="#145566"
                        name="Applications"
                        radius={[0, 5, 5, 0]}
                      />
                      <Bar
                        barSize={14}
                        dataKey="hires"
                        fill="#7eaebb"
                        name="Hires"
                        radius={[0, 5, 5, 0]}
                      />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <EmptyReport>
                  Client application data is unavailable for this scope.
                </EmptyReport>
              )}
              <p className="mt-2 text-[11px] leading-5 text-slate-500">
                Job records do not currently include department classifications;
                the available grouping is by client.
              </p>
            </section>
          </section>

          <section
            aria-labelledby="client-report-heading"
            className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <div className="mb-4">
              <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
                Client Reports
              </p>
              <h2
                className="mt-1 text-lg font-semibold text-slate-950"
                id="client-report-heading"
              >
                Client job and handoff activity
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Handoff counts below are application statuses for jobs at each
                client. The API does not provide client-submission record
                aggregates or per-client submission workflow statuses.
              </p>
            </div>
            {jobsError && <ReportError message={jobsError} />}
            {reportErrors.recruitment && (
              <ReportError message={reportErrors.recruitment} />
            )}
            {clientReportRows.length ? (
              <>
                <div className="space-y-3 md:hidden">
                  {clientReportRows.map((client) => (
                    <article
                      className="rounded-xl border border-slate-200 p-4"
                      key={client.id}
                    >
                      <h3 className="font-semibold text-slate-900">
                        {client.name}
                      </h3>
                      <p className="mt-1 text-xs text-slate-600">
                        {client.jobs} jobs · {client.applications} applications
                      </p>
                      <p className="mt-2 text-xs text-slate-500">
                        Submitted to client {client.submittedToClient} ·
                        approved {client.clientApproved} · rejected{" "}
                        {client.clientRejected}
                      </p>
                      <p className="mt-2 text-xs text-amber-800">
                        Submission record status totals unavailable.
                      </p>
                    </article>
                  ))}
                </div>
                <div className="hidden overflow-x-auto md:block">
                  <table className="w-full min-w-[760px] text-left text-sm">
                    <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                      <tr>
                        <th className="px-4 py-3">Client</th>
                        <th className="px-4 py-3">Jobs</th>
                        <th className="px-4 py-3">Applications</th>
                        <th className="px-4 py-3">Submitted to client</th>
                        <th className="px-4 py-3">Approved</th>
                        <th className="px-4 py-3">Rejected</th>
                        <th className="px-4 py-3">Submission records</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100">
                      {clientReportRows.map((client) => (
                        <tr key={client.id}>
                          <td className="px-4 py-3 font-semibold text-slate-900">
                            {client.name}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {client.jobs}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {client.applications}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {client.submittedToClient}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {client.clientApproved}
                          </td>
                          <td className="px-4 py-3 tabular-nums">
                            {client.clientRejected}
                          </td>
                          <td className="px-4 py-3 text-xs text-amber-800">
                            No aggregate endpoint
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </>
            ) : (
              !isReportLoading &&
              !jobsError &&
              !reportErrors.recruitment && (
                <EmptyReport>
                  No client job or application data matches the selected scope.
                </EmptyReport>
              )
            )}
          </section>

          <section
            aria-labelledby="ats-reports-heading"
            className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
          >
            <div className="mb-4">
              <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
                ATS Reports
              </p>
              <h2
                className="mt-1 text-lg font-semibold text-slate-950"
                id="ats-reports-heading"
              >
                Match distribution and analysis status
              </h2>
              <p className="mt-1 text-xs leading-5 text-slate-500">
                Score distribution includes completed analyses. Processing
                status counts use the selected job and date filters; recruiter
                and client filters are not supported by the ATS results API.
              </p>
            </div>
            <ReportError message={reportErrors.distribution} />
            {distribution ? (
              <AtsMatchDistribution
                description="Latest completed ATS analysis per application in the selected report scope."
                report={distribution}
                title="ATS score distribution"
              />
            ) : (
              !reportErrors.distribution && (
                <EmptyReport>
                  {isReportLoading
                    ? "Loading ATS score distribution..."
                    : "No ATS distribution data is available for this scope."}
                </EmptyReport>
              )
            )}
            <div className="mt-5">
              <h3 className="text-sm font-semibold text-slate-900">
                Analysis processing status
              </h3>
              <ReportError message={reportErrors.analysisStatuses} />
              {analysisStatusCounts ? (
                <div className="mt-3 grid grid-cols-2 gap-3 xl:grid-cols-4">
                  {atsProcessingStatuses.map((status) => (
                    <MetricCard
                      description={`ATS results currently marked ${status}.`}
                      key={status}
                      label={applicationStatusLabel(status)}
                      tone={
                        status === "completed"
                          ? "emerald"
                          : status === "failed"
                            ? "rose"
                            : status === "pending"
                              ? "amber"
                              : "blue"
                      }
                      value={analysisStatusCounts[status]}
                    />
                  ))}
                </div>
              ) : (
                !reportErrors.analysisStatuses && (
                  <EmptyReport>
                    {isReportLoading
                      ? "Loading ATS processing statuses..."
                      : "ATS processing status counts are unavailable."}
                  </EmptyReport>
                )
              )}
            </div>
          </section>

          <section
            aria-labelledby="report-explorer-heading"
            className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
          >
            <div className="border-b border-slate-100 px-4 pt-4 sm:px-6 sm:pt-5">
              <h2
                className="text-lg font-semibold text-slate-950"
                id="report-explorer-heading"
              >
                ATS report details
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Job-wise matching scores, skill categories, recruiter
                performance, and candidate analysis details.
              </p>
              <div
                aria-label="ATS report types"
                className="-mb-px mt-4 flex gap-2 overflow-x-auto"
                role="tablist"
              >
                {reportTabs.map((tab) => (
                  <button
                    aria-selected={activeReport === tab.id}
                    className={`min-h-11 shrink-0 border-b-2 px-3 text-sm font-semibold transition ${
                      activeReport === tab.id
                        ? "border-blue-700 text-blue-800"
                        : "border-transparent text-slate-500 hover:text-slate-800"
                    }`}
                    id={`report-tab-${tab.id}`}
                    key={tab.id}
                    onClick={() => selectReport(tab.id)}
                    role="tab"
                    type="button"
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            <div
              aria-labelledby={`report-tab-${activeReport}`}
              className="p-4 sm:p-6"
              role="tabpanel"
            >
              {activeReport === "jobs" && (
                <section aria-label="Job ATS report">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="font-semibold text-slate-900">
                        Job ATS report
                      </h3>
                      <p className="mt-1 text-xs text-slate-500">
                        Completed candidate analyses grouped by job.
                      </p>
                    </div>
                    <ReportError message={reportErrors.jobs} />
                  </div>
                  {jobsReport?.rows.length ? (
                    <>
                      <div className="space-y-3 lg:hidden">
                        {jobsReport.rows.map((row) => (
                          <article
                            className="rounded-xl border border-slate-200 p-4"
                            key={row.job}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <p className="font-semibold text-slate-900">
                                  {row.jobTitle}
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                  {row.jobId}
                                </p>
                              </div>
                              <span className="text-lg font-semibold tabular-nums text-slate-900">
                                {formatPercent(row.averageScore)}
                              </span>
                            </div>
                            <p className="mt-3 text-xs text-slate-600">
                              {row.applications} ATS analyses
                            </p>
                            <div className="mt-2">
                              <ScoreBandBar
                                strong={row.strongMatch}
                                good={row.goodMatch}
                                moderate={row.moderateMatch}
                                low={row.lowMatch}
                              />
                            </div>
                          </article>
                        ))}
                      </div>
                      <div className="hidden overflow-x-auto lg:block">
                        <table className="w-full min-w-[760px] text-left text-sm">
                          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Job</th>
                              <th className="px-4 py-3">Analyses</th>
                              <th className="px-4 py-3">Average score</th>
                              <th className="px-4 py-3">Score bands</th>
                              <th className="px-4 py-3">Band counts</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {jobsReport.rows.map((row) => (
                              <tr key={row.job}>
                                <td className="px-4 py-3">
                                  <p className="font-semibold text-slate-900">
                                    {row.jobTitle}
                                  </p>
                                  <p className="mt-1 text-xs text-slate-500">
                                    {row.jobId}
                                  </p>
                                </td>
                                <td className="px-4 py-3 tabular-nums">
                                  {row.applications}
                                </td>
                                <td className="px-4 py-3 font-semibold tabular-nums">
                                  {formatPercent(row.averageScore)}
                                </td>
                                <td className="px-4 py-3">
                                  <ScoreBandBar
                                    strong={row.strongMatch}
                                    good={row.goodMatch}
                                    moderate={row.moderateMatch}
                                    low={row.lowMatch}
                                  />
                                </td>
                                <td className="px-4 py-3 text-xs text-slate-600">
                                  {row.strongMatch} strong · {row.goodMatch} good ·{" "}
                                  {row.moderateMatch} moderate · {row.lowMatch} low
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <PaginationFooter
                        page={reportPage}
                        totalPages={jobsReport.pagination.totalPages}
                        onChange={(nextPage) => {
                          setIsReportLoading(true);
                          setReportPage(nextPage);
                        }}
                      />
                    </>
                  ) : (
                    !reportErrors.jobs && (
                      <EmptyReport>
                        {isReportLoading
                          ? "Loading job ATS data..."
                          : "No job ATS data matches the selected filters."}
                      </EmptyReport>
                    )
                  )}
                </section>
              )}

              {activeReport === "skills" && (
                <section aria-label="Skills ATS report">
                  <div className="mb-4">
                    <h3 className="font-semibold text-slate-900">
                      Skills ATS report
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Matched, partially matched, and missing requirements from
                      completed analyses.
                    </p>
                  </div>
                  <ReportError message={reportErrors.skills} />
                  {skillsReport && (
                    <>
                      <div className="mt-4 grid gap-4 xl:grid-cols-3">
                        <SkillsTable
                          title="Matched skills"
                          rows={skillsReport.matchedSkills}
                          total={skillsReport.pagination.matchedSkillsTotal}
                          tone="success"
                        />
                        <SkillsTable
                          title="Partial matches"
                          rows={skillsReport.partialSkills}
                          total={skillsReport.pagination.partialSkillsTotal}
                          tone="warning"
                        />
                        <SkillsTable
                          title="Missing skills"
                          rows={skillsReport.missingSkills}
                          total={skillsReport.pagination.missingSkillsTotal}
                          tone="danger"
                        />
                      </div>
                      <PaginationFooter
                        page={skillsReport.pagination.page}
                        totalPages={Math.max(
                          Math.ceil(
                            skillsReport.pagination.matchedSkillsTotal /
                              pageSize,
                          ),
                          Math.ceil(
                            skillsReport.pagination.partialSkillsTotal /
                              pageSize,
                          ),
                          Math.ceil(
                            skillsReport.pagination.missingSkillsTotal /
                              pageSize,
                          ),
                        )}
                        onChange={(nextPage) => {
                          setIsReportLoading(true);
                          setReportPage(nextPage);
                        }}
                      />
                    </>
                  )}
                  {!skillsReport && !reportErrors.skills && (
                    <EmptyReport>
                      {isReportLoading
                        ? "Loading skills ATS data..."
                        : "No skills report data is available."}
                    </EmptyReport>
                  )}
                </section>
              )}

              {activeReport === "recruiters" && (
                <section aria-label="Recruiter ATS performance report">
                  <div className="mb-4">
                    <h3 className="font-semibold text-slate-900">
                      Recruiter performance
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      ATS analysis volume and weighted average match score for
                      recruiter-owned jobs.
                    </p>
                  </div>
                  <ReportError message={reportErrors.recruiters} />
                  {recruitersReport?.rows.length ? (
                    <>
                      <div className="space-y-3 lg:hidden">
                        {recruitersReport.rows.map((row) => (
                          <article
                            className="rounded-xl border border-slate-200 p-4"
                            key={row.recruiterId}
                          >
                            <div className="flex items-start justify-between gap-3">
                              <div>
                                <h4 className="font-semibold text-slate-900">
                                  {row.recruiterName}
                                </h4>
                                <p className="mt-1 text-xs text-slate-500">
                                  {row.jobs} jobs · {row.applications} analyses
                                </p>
                              </div>
                              <span className="text-lg font-semibold tabular-nums text-blue-800">
                                {formatPercent(row.averageScore)}
                              </span>
                            </div>
                          </article>
                        ))}
                      </div>
                      <div className="hidden overflow-x-auto lg:block">
                        <table className="w-full min-w-[600px] text-left text-sm">
                          <thead className="bg-slate-50 text-[11px] uppercase tracking-wide text-slate-500">
                            <tr>
                              <th className="px-4 py-3">Recruiter</th>
                              <th className="px-4 py-3">Jobs</th>
                              <th className="px-4 py-3">ATS analyses</th>
                              <th className="px-4 py-3">Average match</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-100">
                            {recruitersReport.rows.map((row) => (
                              <tr key={row.recruiterId}>
                                <td className="px-4 py-3 font-semibold text-slate-900">
                                  {row.recruiterName}
                                </td>
                                <td className="px-4 py-3 tabular-nums">
                                  {row.jobs}
                                </td>
                                <td className="px-4 py-3 tabular-nums">
                                  {row.applications}
                                </td>
                                <td className="px-4 py-3 font-semibold tabular-nums">
                                  {formatPercent(row.averageScore)}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                      <PaginationFooter
                        page={recruitersReport.pagination.page}
                        totalPages={recruitersReport.pagination.totalPages}
                        onChange={(nextPage) => {
                          setIsReportLoading(true);
                          setReportPage(nextPage);
                        }}
                      />
                    </>
                  ) : (
                    !reportErrors.recruiters && (
                      <EmptyReport>
                        {isReportLoading
                          ? "Loading recruiter performance..."
                          : "No recruiter performance data matches the selected filters."}
                      </EmptyReport>
                    )
                  )}
                </section>
              )}

              {activeReport === "candidate" && (
                <section aria-label="Candidate ATS report">
                  <div className="mb-4">
                    <h3 className="font-semibold text-slate-900">
                      Candidate ATS report
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Select a candidate with ATS activity to review their
                      analysis history.
                    </p>
                  </div>
                  <form
                    className="flex flex-col gap-3 sm:flex-row sm:items-end"
                    onSubmit={(event) => {
                      event.preventDefault();
                      runCandidateReport();
                    }}
                  >
                    <label
                      className="min-w-0 flex-1 text-xs font-semibold text-slate-600"
                      htmlFor="candidate-report-select"
                    >
                      Candidate
                      <select
                        className={inputClassName}
                        disabled={!candidateOptions.length}
                        id="candidate-report-select"
                        onChange={(event) => {
                            setCandidateIdDraft(event.currentTarget.value);
                            setCandidateIdManual("");
                        }}
                        value={candidateIdDraft}
                      >
                        <option value="">
                          {candidateOptions.length
                            ? "Select candidate"
                            : "No ATS candidates available"}
                        </option>
                        {candidateOptions.map((candidate) => (
                          <option key={candidate.id} value={candidate.id}>
                            {candidate.label}
                          </option>
                        ))}
                      </select>
                    </label>
                    <label
                      className="min-w-0 flex-1 text-xs font-semibold text-slate-600"
                      htmlFor="candidate-report-id"
                    >
                      Or enter candidate record ID
                      <input
                        autoComplete="off"
                        className={inputClassName}
                        id="candidate-report-id"
                        onChange={(event) =>
                          setCandidateIdManual(event.currentTarget.value)
                        }
                        placeholder="MongoDB candidate ID"
                        value={candidateIdManual}
                      />
                    </label>
                    <button
                      className="min-h-10 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:opacity-50"
                      disabled={
                        (!candidateIdDraft && !candidateIdManual.trim()) ||
                        isReportLoading
                      }
                      type="submit"
                    >
                      Load candidate report
                    </button>
                  </form>
                  {reportErrors.candidateOptions && (
                    <ReportError message={reportErrors.candidateOptions} />
                  )}
                  <div className="mt-4">
                    <ReportError message={reportErrors.candidate} />
                  </div>
                  {candidateReport && (
                    <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
                      <div className="border-b border-slate-100 bg-slate-50 px-4 py-4">
                        <p className="font-semibold text-slate-950">
                          {candidateReport.candidate?.fullName ?? "Candidate"}
                        </p>
                        {candidateReport.candidate?.email && (
                          <p className="mt-1 text-sm text-slate-500">
                            {candidateReport.candidate.email}
                          </p>
                        )}
                        <p className="mt-2 text-xs text-slate-500">
                          {candidateReport.pagination.total} ATS analyses
                        </p>
                      </div>
                      {candidateReport.analyses.length ? (
                        <div className="divide-y divide-slate-100">
                          {candidateReport.analyses.map((analysis) => {
                            const job =
                              typeof analysis.job === "string"
                                ? analysis.job
                                : `${analysis.job.jobId ?? ""} ${analysis.job.jobTitle ?? ""}`.trim();
                            const application =
                              typeof analysis.application === "string"
                                ? analysis.application
                                : analysis.application.applicationId ?? "Application";
                            return (
                              <article
                                className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between"
                                key={analysis._id}
                              >
                                <div className="min-w-0">
                                  <p className="truncate font-semibold text-slate-900">
                                    {job || "Job details unavailable"}
                                  </p>
                                  <p className="mt-1 text-xs text-slate-500">
                                    {application} · {formatDate(analysis.createdAt)}
                                  </p>
                                  {analysis.automatedSummary && (
                                    <p className="mt-2 line-clamp-2 text-sm text-slate-600">
                                      {analysis.automatedSummary}
                                    </p>
                                  )}
                                  {analysis.categoryScores.length > 0 && (
                                    <ul
                                      aria-label="ATS category scores"
                                      className="mt-3 grid gap-2 sm:grid-cols-2"
                                    >
                                      {analysis.categoryScores.map(
                                        (category) => (
                                          <li
                                            className="rounded-lg bg-slate-50 p-2.5"
                                            key={`${analysis._id}-${category.category}-${category.name}`}
                                          >
                                            <div className="flex items-center justify-between gap-2 text-xs">
                                              <span className="font-medium text-slate-700">
                                                {category.name}
                                              </span>
                                              <span className="shrink-0 tabular-nums text-slate-600">
                                                {formatPercent(category.score)}
                                              </span>
                                            </div>
                                            <div
                                              aria-label={`${category.name}: ${formatPercent(category.score)}`}
                                              aria-valuemax={100}
                                              aria-valuemin={0}
                                              aria-valuenow={category.score}
                                              className="mt-2 h-1.5 overflow-hidden rounded-full bg-slate-200"
                                              role="progressbar"
                                            >
                                              <div
                                                className="h-full rounded-full bg-blue-600"
                                                style={{
                                                  width: `${Math.min(
                                                    100,
                                                    Math.max(0, category.score),
                                                  )}%`,
                                                }}
                                              />
                                            </div>
                                          </li>
                                        ),
                                      )}
                                    </ul>
                                  )}
                                </div>
                                <div className="flex shrink-0 items-center gap-2">
                                  <StatusBadge
                                    label={applicationStatusLabel(
                                      analysis.processingStatus,
                                    )}
                                    tone={
                                      analysis.processingStatus === "completed"
                                        ? "success"
                                        : analysis.processingStatus === "failed"
                                          ? "danger"
                                          : analysis.processingStatus ===
                                              "pending"
                                            ? "warning"
                                            : "info"
                                    }
                                  />
                                  <span className="font-semibold tabular-nums text-slate-900">
                                    {analysis.overallScore === undefined
                                      ? "—"
                                      : formatPercent(analysis.overallScore)}
                                  </span>
                                  {analysis.scoreBand && (
                                    <StatusBadge
                                      label={formatBand(analysis.scoreBand)}
                                      tone={
                                        analysis.scoreBand === "strong_match"
                                          ? "success"
                                          : analysis.scoreBand === "low_match"
                                            ? "danger"
                                            : "info"
                                      }
                                    />
                                  )}
                                </div>
                              </article>
                            );
                          })}
                        </div>
                      ) : (
                        <p className="p-4 text-sm text-slate-500">
                          No analysis results are available for this candidate.
                        </p>
                      )}
                      <PaginationFooter
                        page={candidateReport.pagination.page}
                        totalPages={candidateReport.pagination.totalPages}
                        onChange={(nextPage) => {
                          setIsReportLoading(true);
                          setReportPage(nextPage);
                        }}
                      />
                    </div>
                  )}
                </section>
              )}
            </div>
          </section>

          {canExportReports && (
            <section
              aria-labelledby="report-export-heading"
              className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
            >
            <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
                  Data delivery
                </p>
                <h2
                  className="mt-1 text-lg font-semibold text-slate-950"
                  id="report-export-heading"
                >
                  Export center
                </h2>
                <p className="mt-1 text-sm text-slate-500">
                  Download supported recruitment and ATS data in CSV or Excel
                  format.
                </p>
              </div>
            </div>
            <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
              <label
                className="text-xs font-semibold text-slate-600"
                htmlFor="recruitment-export-type"
              >
                Recruitment report
                <select
                  className={inputClassName}
                  id="recruitment-export-type"
                  onChange={(event) =>
                    setRecruitmentExportType(
                      event.currentTarget.value as RecruitmentExportType,
                    )
                  }
                  value={recruitmentExportType}
                >
                  <option value="summary">Executive summary</option>
                  <option value="applications">Applications</option>
                  <option value="candidates">Candidate profiles</option>
                </select>
              </label>
              <label
                className="text-xs font-semibold text-slate-600"
                htmlFor="recruitment-export-format"
              >
                Recruitment file format
                <select
                  className={inputClassName}
                  id="recruitment-export-format"
                  onChange={(event) =>
                    setRecruitmentExportFormat(
                      event.currentTarget.value as "csv" | "xlsx",
                    )
                  }
                  value={recruitmentExportFormat}
                >
                  <option value="csv">CSV</option>
                  <option value="xlsx">Excel (.xlsx)</option>
                </select>
              </label>
              <button
                className="min-h-10 self-end rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={isExporting || isReportLoading}
                onClick={() => void downloadRecruitmentReport()}
                type="button"
              >
                {isExporting ? "Exporting..." : "Export recruitment report"}
              </button>
              <label
                className="text-xs font-semibold text-slate-600"
                htmlFor="ats-export-type"
              >
                ATS report
                <select
                  className={inputClassName}
                  id="ats-export-type"
                  onChange={(event) =>
                    setExportType(event.currentTarget.value as ATSReportType)
                  }
                  value={exportType}
                >
                  <option value="distribution">ATS distribution</option>
                  <option value="jobs">Job ATS report</option>
                  <option value="skills">Skills ATS report</option>
                  <option value="recruiters">Recruiter performance</option>
                  <option value="candidate">Candidate ATS report</option>
                </select>
              </label>
              <label
                className="text-xs font-semibold text-slate-600"
                htmlFor="ats-export-format"
              >
                ATS file format
                <select
                  className={inputClassName}
                  id="ats-export-format"
                  onChange={(event) =>
                    setExportFormat(event.currentTarget.value as "csv" | "xlsx")
                  }
                  value={exportFormat}
                >
                  <option value="csv">CSV</option>
                  <option value="xlsx">Excel (.xlsx)</option>
                </select>
              </label>
              <button
                className="min-h-10 self-end rounded-lg border border-slate-300 px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={
                  !candidateExportReady || isExporting || isReportLoading
                }
                onClick={() => void downloadATSReport()}
                type="button"
              >
                {isExporting ? "Exporting..." : "Export ATS report"}
              </button>
            </div>
            {exportType === "candidate" && !candidateId && (
              <p className="mt-2 text-xs text-amber-800">
                Load a candidate report before exporting candidate data.
              </p>
            )}
            {feedback && (
              <p className="mt-3 text-sm text-rose-700" role="alert">
                {feedback}
              </p>
            )}
          </section>
          )}
        </>
      )}
    </main>
  );
}
