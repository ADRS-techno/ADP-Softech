"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { Pagination } from "@/components/ui/pagination";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAsyncData } from "@/hooks/use-async-data";
import { useAuth } from "@/hooks/use-auth";
import { getJobs } from "@/services/jobs.service";
import { exportATSReport, getATSResults } from "@/services/ats.service";
import type {
  ATSAnalysis,
  ATSProcessingStatus,
  ATSResultsFilters,
  ATSScoreBand,
} from "@/types/admin-workflows";
import type { ApiJob } from "@/types/api";

const pageSize = 20;
const queuePreviewLimit = 5;

const scoreBands: Array<{ value: ATSScoreBand; label: string }> = [
  { value: "strong_match", label: "Strong match" },
  { value: "good_match", label: "Good match" },
  { value: "moderate_match", label: "Moderate match" },
  { value: "low_match", label: "Low match" },
];

const statuses: ATSProcessingStatus[] = [
  "pending",
  "processing",
  "completed",
  "failed",
];
const statusSummaryStatuses: ATSProcessingStatus[] = [
  "pending",
  "processing",
  "completed",
  "failed",
];

const statusTones: Record<
  ATSProcessingStatus,
  "info" | "warning" | "success" | "danger"
> = {
  pending: "warning",
  processing: "info",
  completed: "success",
  failed: "danger",
};

const fieldClassName =
  "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

function populatedLabel(
  value:
    | string
    | { jobTitle?: string; fullName?: string; name?: string }
    | undefined,
): string {
  if (!value) return "—";
  if (typeof value === "string") return value;
  return value.fullName ?? value.name ?? value.jobTitle ?? "—";
}

function bandLabel(band?: string) {
  return (
    scoreBands.find((item) => item.value === band)?.label ??
    (band ? band.replaceAll("_", " ") : "Not scored")
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "—"
    : date.toLocaleDateString(undefined, {
        day: "numeric",
        month: "short",
        year: "numeric",
      });
}

function scoreText(analysis: ATSAnalysis) {
  return analysis.overallScore === undefined
    ? "—"
    : `${Math.round(analysis.overallScore)}%`;
}

function AnalysisLink({
  analysis,
  children,
}: {
  analysis: ATSAnalysis;
  children: React.ReactNode;
}) {
  return (
    <Link
      className="font-semibold text-blue-700 transition hover:text-blue-900"
      href={`/admin/ats/${analysis.application}`}
    >
      {children}
    </Link>
  );
}

export function AtsReportsLiveView() {
  const { hasPermission } = useAuth("admin");
  const canExportReports = hasPermission("reports.export");
  const [draft, setDraft] = useState<
    Omit<ATSResultsFilters, "page" | "limit">
  >({});
  const [filters, setFilters] = useState<
    Omit<ATSResultsFilters, "page" | "limit">
  >({});
  const [page, setPage] = useState(1);
  const [analyses, setAnalyses] = useState<ATSAnalysis[]>([]);
  const [queueAnalyses, setQueueAnalyses] = useState<ATSAnalysis[]>([]);
  const [statusCounts, setStatusCounts] = useState<
    Record<ATSProcessingStatus, number> | null
  >(null);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(0);
  const [isLoading, setIsLoading] = useState(true);
  const [isQueueLoading, setIsQueueLoading] = useState(true);
  const [error, setError] = useState("");
  const [queueError, setQueueError] = useState("");
  const [reportType, setReportType] = useState<
    "distribution" | "jobs" | "skills" | "recruiters"
  >("distribution");
  const [exportFormat, setExportFormat] = useState<"csv" | "xlsx">("csv");
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState("");

  const jobsFetcher = useCallback(() => getJobs(), []);
  const {
    data: jobs,
    isLoading: isLoadingJobs,
    error: jobsError,
  } = useAsyncData<ApiJob[]>(jobsFetcher);

  const loadResults = useCallback(async () => {
    setIsLoading(true);
    try {
      const response = await getATSResults({
        ...filters,
        page,
        limit: pageSize,
      });
      setAnalyses(response.analyses);
      setTotal(response.pagination.total);
      setTotalPages(response.pagination.totalPages);
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error ? cause.message : "Unable to load ATS results.",
      );
      setAnalyses([]);
      setTotal(0);
      setTotalPages(0);
    } finally {
      setIsLoading(false);
    }
  }, [filters, page]);

  useEffect(() => {
    let active = true;
    async function fetchResults() {
      try {
        const response = await getATSResults({
          ...filters,
          page,
          limit: pageSize,
        });
        if (!active) return;
        setAnalyses(response.analyses);
        setTotal(response.pagination.total);
        setTotalPages(response.pagination.totalPages);
        setError("");
      } catch (cause) {
        if (!active) return;
        setError(
          cause instanceof Error ? cause.message : "Unable to load ATS results.",
        );
        setAnalyses([]);
        setTotal(0);
        setTotalPages(0);
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void fetchResults();
    return () => {
      active = false;
    };
  }, [filters, page]);

  useEffect(() => {
    let active = true;

    async function fetchQueueSummary() {
      try {
        const [pending, processing, completed, failed] = await Promise.all(
          statusSummaryStatuses.map((status) =>
            getATSResults({
              page: 1,
              limit:
                status === "pending" || status === "processing"
                  ? queuePreviewLimit
                  : 1,
              jobId: filters.jobId,
              startDate: filters.startDate,
              endDate: filters.endDate,
              status,
            }),
          ),
        );
        if (!active) return;
        setStatusCounts({
          pending: pending.pagination.total,
          processing: processing.pagination.total,
          completed: completed.pagination.total,
          failed: failed.pagination.total,
        });
        setQueueAnalyses(
          [...pending.analyses, ...processing.analyses].sort(
            (left, right) =>
              new Date(right.createdAt).getTime() -
              new Date(left.createdAt).getTime(),
          ),
        );
        setQueueError("");
      } catch (cause) {
        if (!active) return;
        setStatusCounts(null);
        setQueueAnalyses([]);
        setQueueError(
          cause instanceof Error
            ? cause.message
            : "Unable to load ATS queue status.",
        );
      } finally {
        if (active) setIsQueueLoading(false);
      }
    }

    void fetchQueueSummary();
    return () => {
      active = false;
    };
  }, [filters.endDate, filters.jobId, filters.startDate]);

  function applyFilters() {
    setIsLoading(true);
    setIsQueueLoading(true);
    setPage(1);
    setFilters({ ...draft });
  }

  function clearFilters() {
    setIsLoading(true);
    setIsQueueLoading(true);
    setDraft({});
    setFilters({});
    setPage(1);
  }

  async function exportReport() {
    setIsExporting(true);
    setExportError("");
    try {
      const result = await exportATSReport(
        reportType,
        {
          jobId: filters.jobId,
          startDate: filters.startDate,
          endDate: filters.endDate,
          limit: 1000,
        },
        exportFormat,
      );
      const url = URL.createObjectURL(result.blob);
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = result.fileName;
      anchor.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setExportError(
        cause instanceof Error ? cause.message : "Unable to export ATS report.",
      );
    } finally {
      setIsExporting(false);
    }
  }

  const hasFilters = Object.values(filters).some(Boolean);

  return (
    <section
      aria-label="ATS queue and results"
      className="space-y-5"
    >
      <section
        aria-labelledby="ats-queue-heading"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="border-b border-slate-100 px-4 py-4 sm:px-6 sm:py-5">
          <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
            ATS Operations
          </p>
          <h2
            className="mt-1 text-lg font-semibold text-slate-950"
            id="ats-queue-heading"
          >
            ATS Queue
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Monitor pending and processing analyses, then open a work item for
            review or action.
          </p>
        </div>
        {queueError && (
          <p
            className="mx-4 mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 sm:mx-6"
            role="alert"
          >
            {queueError}
          </p>
        )}
        {statusCounts && (
          <div
            aria-label="ATS processing status KPIs"
            className="grid grid-cols-2 gap-3 p-4 sm:grid-cols-4 sm:p-5"
          >
            {statusSummaryStatuses.map((status) => (
              <article
                className="rounded-xl border border-slate-200 bg-slate-50/70 p-3 sm:p-4"
                key={status}
              >
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  {status}
                </p>
                <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-950">
                  {statusCounts[status].toLocaleString()}
                </p>
                <p className="mt-1 text-[11px] text-slate-500">
                  Analyses in this status
                </p>
              </article>
            ))}
          </div>
        )}
        <div className="border-t border-slate-100">
          <div className="flex flex-col gap-1 px-4 py-4 sm:flex-row sm:items-end sm:justify-between sm:px-6">
            <div>
              <h3 className="font-semibold text-slate-900">
                Pending and processing work
              </h3>
              <p className="mt-1 text-xs text-slate-500">
                Showing up to {queuePreviewLimit} latest items per status. Use
                the ATS Results filters below to inspect the full list.
              </p>
            </div>
            {statusCounts && (
              <span className="text-xs font-medium text-slate-600">
                {(
                  statusCounts.pending + statusCounts.processing
                ).toLocaleString()}{" "}
                items in queue
              </span>
            )}
          </div>
          <div className="divide-y divide-slate-100 lg:hidden">
            {isQueueLoading ? (
              <p className="px-4 py-8 text-center text-sm text-slate-500">
                Loading ATS queue...
              </p>
            ) : queueError ? null : queueAnalyses.length ? (
              queueAnalyses.map((analysis) => (
                <article className="p-4" key={analysis._id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="truncate text-xs font-medium text-slate-500">
                        {populatedLabel(analysis.job)}
                      </p>
                      <h4 className="mt-1 truncate font-semibold text-slate-900">
                        {populatedLabel(analysis.candidate)}
                      </h4>
                      <p className="mt-1 text-xs text-slate-500">
                        Application {String(analysis.application)}
                      </p>
                    </div>
                    <StatusBadge
                      label={analysis.processingStatus}
                      tone={statusTones[analysis.processingStatus]}
                    />
                  </div>
                  <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-3">
                    <span className="text-xs text-slate-500">
                      Updated {formatDate(analysis.createdAt)}
                    </span>
                    <AnalysisLink analysis={analysis}>
                      Open work item →
                    </AnalysisLink>
                  </div>
                </article>
              ))
            ) : (
              <p className="px-4 py-8 text-center text-sm text-slate-500">
                No pending or processing analyses match the selected job and
                date filters.
              </p>
            )}
          </div>
          <div className="hidden overflow-x-auto lg:block">
            <table className="w-full min-w-[760px] text-left text-sm">
              <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3">Candidate / job</th>
                  <th className="px-4 py-3">Queue status</th>
                  <th className="px-4 py-3">Updated</th>
                  <th className="px-5 py-3 text-right">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {isQueueLoading ? (
                  <tr>
                    <td
                      className="px-5 py-8 text-center text-sm text-slate-500"
                      colSpan={4}
                    >
                      Loading ATS queue...
                    </td>
                  </tr>
                ) : queueError ? null : queueAnalyses.length ? (
                  queueAnalyses.map((analysis) => (
                    <tr key={analysis._id}>
                      <td className="px-5 py-3">
                        <p className="font-semibold text-slate-900">
                          {populatedLabel(analysis.candidate)}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          {populatedLabel(analysis.job)} · Application{" "}
                          {String(analysis.application)}
                        </p>
                      </td>
                      <td className="px-4 py-3">
                        <StatusBadge
                          label={analysis.processingStatus}
                          tone={statusTones[analysis.processingStatus]}
                        />
                      </td>
                      <td className="px-4 py-3 text-xs text-slate-600">
                        {formatDate(analysis.createdAt)}
                      </td>
                      <td className="px-5 py-3 text-right">
                        <AnalysisLink analysis={analysis}>
                          Open work item →
                        </AnalysisLink>
                      </td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td
                      className="px-5 py-8 text-center text-sm text-slate-500"
                      colSpan={4}
                    >
                      No pending or processing analyses match the selected job
                      and date filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </section>

      <section
        aria-labelledby="ats-results-heading"
        className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-col gap-4 border-b border-slate-100 px-4 py-4 sm:px-6 lg:flex-row lg:items-center lg:justify-between">
          <div>
            <h2
              className="font-semibold text-slate-950"
              id="ats-results-heading"
            >
              ATS Results
            </h2>
            <p className="mt-1 text-xs leading-5 text-slate-500">
              Review analysis outcomes across all processing statuses. Open a
              result for the full analysis, history, and recruiter workflow.
            </p>
          </div>
          {canExportReports && (
            <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-2 sm:flex">
              <label className="sr-only" htmlFor="ats-export-type">
                Export report type
              </label>
              <select
                className="min-w-0 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-700 sm:text-sm"
                id="ats-export-type"
                onChange={(event) =>
                  setReportType(
                    event.currentTarget.value as typeof reportType,
                  )
                }
                value={reportType}
              >
                <option value="distribution">Distribution report</option>
                <option value="jobs">Jobs report</option>
                <option value="skills">Skills report</option>
                <option value="recruiters">Recruiters report</option>
              </select>
              <label className="sr-only" htmlFor="ats-export-format">
                Export format
              </label>
              <select
                className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-xs text-slate-700 sm:text-sm"
                id="ats-export-format"
                onChange={(event) =>
                  setExportFormat(event.currentTarget.value as typeof exportFormat)
                }
                value={exportFormat}
              >
                <option value="csv">CSV</option>
                <option value="xlsx">XLSX</option>
              </select>
              <button
                className="col-span-2 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50 sm:col-span-1"
                disabled={isExporting}
                onClick={() => void exportReport()}
                type="button"
              >
                {isExporting ? "Exporting..." : "Export report"}
              </button>
            </div>
          )}
        </div>

        {exportError && (
          <p
            className="mx-4 mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 sm:mx-6"
            role="alert"
          >
            {exportError}
          </p>
        )}

        <div className="grid gap-3 border-b border-slate-100 bg-slate-50/60 p-4 sm:grid-cols-2 sm:p-5 xl:grid-cols-5">
          <label className="text-xs font-semibold text-slate-600">
            Job
            <select
              className={fieldClassName}
              disabled={isLoadingJobs || Boolean(jobsError)}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  jobId: event.currentTarget.value || undefined,
                }))
              }
              value={draft.jobId ?? ""}
            >
              <option value="">
                {isLoadingJobs ? "Loading jobs..." : "All jobs"}
              </option>
              {(jobs ?? []).map((job) => (
                <option key={job._id} value={job._id}>
                  {job.jobId} · {job.jobTitle}
                </option>
              ))}
            </select>
            {jobsError && (
              <span className="mt-1 block text-xs text-rose-700">
                {jobsError}
              </span>
            )}
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Match band
            <select
              className={fieldClassName}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  scoreBand:
                    (event.currentTarget.value as ATSScoreBand) || undefined,
                }))
              }
              value={draft.scoreBand ?? ""}
            >
              <option value="">All match bands</option>
              {scoreBands.map((band) => (
                <option key={band.value} value={band.value}>
                  {band.label}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Processing status
            <select
              className={fieldClassName}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  status:
                    (event.currentTarget.value as ATSProcessingStatus) ||
                    undefined,
                }))
              }
              value={draft.status ?? ""}
            >
              <option value="">All statuses</option>
              {statuses.map((status) => (
                <option key={status} value={status}>
                  {status}
                </option>
              ))}
            </select>
          </label>
          <label className="text-xs font-semibold text-slate-600">
            From
            <input
              className={fieldClassName}
              max={draft.endDate || undefined}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  startDate: event.currentTarget.value || undefined,
                }))
              }
              type="date"
              value={draft.startDate ?? ""}
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            To
            <input
              className={fieldClassName}
              min={draft.startDate || undefined}
              onChange={(event) =>
                setDraft((current) => ({
                  ...current,
                  endDate: event.currentTarget.value || undefined,
                }))
              }
              type="date"
              value={draft.endDate ?? ""}
            />
          </label>
          <div className="flex flex-wrap items-end gap-2 sm:col-span-2 xl:col-span-5">
            <button
              className="min-h-10 rounded-lg bg-blue-700 px-4 text-sm font-semibold text-white transition hover:bg-blue-800"
              onClick={applyFilters}
              type="button"
            >
              Apply filters
            </button>
            <button
              className="min-h-10 rounded-lg border border-slate-300 bg-white px-4 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
              onClick={clearFilters}
              type="button"
            >
              Clear
            </button>
            {hasFilters && (
              <span className="self-center text-xs text-slate-500">
                Filtered results
              </span>
            )}
            <span className="ml-auto self-center text-sm text-slate-500">
              {total} {total === 1 ? "analysis" : "analyses"}
            </span>
          </div>
        </div>

        {error && (
          <div
            className="m-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800 sm:m-5"
            role="alert"
          >
            <span>{error}</span>
            <button
              className="font-semibold underline"
              onClick={() => void loadResults()}
              type="button"
            >
              Retry
            </button>
          </div>
        )}

        <div className="divide-y divide-slate-100 lg:hidden">
          {isLoading ? (
            <p className="px-4 py-12 text-center text-sm text-slate-500">
              Loading ATS analyses...
            </p>
          ) : analyses.length ? (
            analyses.map((analysis) => (
              <article className="p-4 sm:p-5" key={analysis._id}>
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="truncate text-xs font-medium text-slate-500">
                      {populatedLabel(analysis.job)}
                    </p>
                    <h3 className="mt-1 truncate font-semibold text-slate-900">
                      {populatedLabel(analysis.candidate)}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Application {String(analysis.application)}
                    </p>
                  </div>
                  <span className="shrink-0 text-xl font-semibold tabular-nums text-slate-950">
                    {scoreText(analysis)}
                  </span>
                </div>
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <StatusBadge
                    label={analysis.processingStatus}
                    tone={statusTones[analysis.processingStatus]}
                  />
                  <span className="rounded-full bg-slate-100 px-2.5 py-1 text-xs font-medium capitalize text-slate-700">
                    {bandLabel(analysis.scoreBand)}
                  </span>
                  {analysis.manualReviewRequired && (
                    <span className="rounded-full bg-amber-50 px-2.5 py-1 text-xs font-medium text-amber-800">
                      Review required
                    </span>
                  )}
                </div>
                <div className="mt-4 flex items-center justify-between border-t border-slate-100 pt-3">
                  <span className="text-xs text-slate-500">
                    Updated {formatDate(analysis.createdAt)}
                  </span>
                  <AnalysisLink analysis={analysis}>Review analysis →</AnalysisLink>
                </div>
              </article>
            ))
          ) : (
            <p className="px-4 py-12 text-center text-sm text-slate-500">
              No ATS analyses match the selected filters.
            </p>
          )}
        </div>

        <div className="hidden overflow-x-auto lg:block">
          <table className="w-full min-w-[980px] text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Candidate / job</th>
                <th className="px-4 py-3.5">Score</th>
                <th className="px-4 py-3.5">Match band</th>
                <th className="px-4 py-3.5">Processing</th>
                <th className="px-4 py-3.5">Recruiter review</th>
                <th className="px-4 py-3.5">Updated</th>
                <th className="px-5 py-3.5 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {isLoading ? (
                <tr>
                  <td
                    className="px-5 py-12 text-center text-sm text-slate-500"
                    colSpan={7}
                  >
                    Loading ATS analyses...
                  </td>
                </tr>
              ) : analyses.length ? (
                analyses.map((analysis) => (
                  <tr className="transition hover:bg-slate-50/80" key={analysis._id}>
                    <td className="px-5 py-4">
                      <p className="font-semibold text-slate-900">
                        {populatedLabel(analysis.candidate)}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {populatedLabel(analysis.job)}
                      </p>
                      <p className="mt-1 text-[11px] text-slate-400">
                        Application {String(analysis.application)}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-base font-semibold tabular-nums text-slate-900">
                      {scoreText(analysis)}
                    </td>
                    <td className="px-4 py-4 capitalize text-slate-700">
                      {bandLabel(analysis.scoreBand)}
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge
                        label={analysis.processingStatus}
                        tone={statusTones[analysis.processingStatus]}
                      />
                    </td>
                    <td className="px-4 py-4 text-slate-600">
                      {analysis.manualReviewRequired ? (
                        <span className="font-medium text-amber-800">
                          Review required
                        </span>
                      ) : (
                        "—"
                      )}
                    </td>
                    <td className="px-4 py-4 text-xs text-slate-600">
                      {formatDate(analysis.createdAt)}
                    </td>
                    <td className="px-5 py-4 text-right">
                      <AnalysisLink analysis={analysis}>Review →</AnalysisLink>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td
                    className="px-5 py-12 text-center text-sm text-slate-500"
                    colSpan={7}
                  >
                    No ATS analyses match the selected filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        {totalPages > 1 && (
          <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
            <p className="text-xs text-slate-500">
              Page {page} of {totalPages}
            </p>
            <Pagination
              currentPage={page}
              onPageChange={(nextPage) => {
                setIsLoading(true);
                setPage(nextPage);
              }}
              totalPages={totalPages}
            />
          </div>
        )}
      </section>
    </section>
  );
}
