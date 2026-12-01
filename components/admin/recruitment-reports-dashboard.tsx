"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useAsyncData } from "@/hooks/use-async-data";
import { useAuth } from "@/hooks/use-auth";
import { exportReports, getReports } from "@/services/admin-management.service";
import { getClients } from "@/services/clients.service";
import { getJobs } from "@/services/jobs.service";
import { getRecruiters } from "@/services/users.service";
import type { ApiClient, ApiJob, ApiReports, ApiUser, DashboardFilters } from "@/types/api";

type ReportFilters = Required<DashboardFilters>;
type ReportSelectors = { clients: ApiClient[]; recruiters: ApiUser[] };

const emptyFilters: ReportFilters = {
  startDate: "",
  endDate: "",
  recruiterId: "",
  clientId: "",
  jobId: "",
};

function toReportQuery(filters: ReportFilters): Record<string, string | undefined> {
  return Object.fromEntries(
    Object.entries(filters).map(([key, value]) => [key, value || undefined]),
  );
}

export function RecruitmentReportsDashboard() {
  const { isAuthenticated, isVerifying, user } = useAuth("admin");
  const isSuperAdmin = user?.role === "super_admin";
  const isReady = isAuthenticated && !isVerifying;
  const [draftFilters, setDraftFilters] = useState<ReportFilters>(emptyFilters);
  const [appliedFilters, setAppliedFilters] = useState<ReportFilters>(emptyFilters);
  const [reportData, setReportData] = useState<ApiReports | null>(null);
  const [isReportLoading, setIsReportLoading] = useState(false);
  const [reportError, setReportError] = useState<string | null>(null);
  const [feedback, setFeedback] = useState("");
  const [isExporting, setIsExporting] = useState(false);
  const [isRefreshPending, setIsRefreshPending] = useState(false);

  const jobFetcher = useCallback(() => getJobs(), []);
  const selectorFetcher = useCallback(async (): Promise<ReportSelectors> => {
    const [recruiters, clients] = await Promise.all([getRecruiters(), getClients()]);
    return { recruiters, clients };
  }, []);
  const { data: jobs, isLoading: areJobsLoading, error: jobsError } = useAsyncData<ApiJob[]>(
    jobFetcher,
    isReady,
  );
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

    let cancelled = false;
    Promise.resolve()
      .then(() => {
        if (cancelled) return null;
        setIsReportLoading(true);
        setReportError(null);
        return getReports(toReportQuery(appliedFilters));
      })
      .then((reports) => {
        if (!cancelled && reports) setReportData(reports);
      })
      .catch((error: unknown) => {
        if (!cancelled) {
          setReportError(error instanceof Error ? error.message : "Unable to load reports.");
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsReportLoading(false);
          setIsRefreshPending(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [appliedFilters, isReady]);

  const jobOptions = useMemo(
    () => (jobs ?? []).map((job) => ({ id: job._id, label: `${job.jobId} · ${job.jobTitle}` })),
    [jobs],
  );
  const recruiterOptions = useMemo(
    () =>
      (selectors?.recruiters ?? [])
        .map((recruiter) => ({
          id: recruiter._id ?? recruiter.id ?? "",
          label: recruiter.email ? `${recruiter.name} (${recruiter.email})` : recruiter.name,
        }))
        .filter((recruiter) => recruiter.id),
    [selectors?.recruiters],
  );
  const clientOptions = useMemo(
    () => (selectors?.clients ?? []).map((client) => ({ id: client._id, label: client.companyName })),
    [selectors?.clients],
  );

  function applyFilters() {
    if (dateRangeError) return;
    setIsRefreshPending(true);
    setAppliedFilters({ ...filtersForCurrentRole(draftFilters) });
  }

  function clearFilters() {
    setDraftFilters(emptyFilters);
    setIsRefreshPending(true);
    setAppliedFilters({ ...emptyFilters });
  }

  async function download() {
    setFeedback("");
    setIsExporting(true);
    try {
      const blob = await exportReports(toReportQuery(appliedFilters));
      const href = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = href;
      link.download = "adp-reports.csv";
      link.click();
      URL.revokeObjectURL(href);
    } catch (error) {
      setFeedback(error instanceof Error ? error.message : "Unable to export reports.");
    } finally {
      setIsExporting(false);
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-5 py-8">
      <h1 className="text-3xl font-semibold">Recruitment Reports</h1>

      <div className="mt-6 grid gap-3 rounded-xl border bg-white p-5 sm:grid-cols-2 lg:grid-cols-5">
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="report-start-date">Start date</label>
          <input id="report-start-date" value={draftFilters.startDate} onChange={(event) => updateFilter("startDate", event.target.value)} max={draftFilters.endDate || undefined} type="date" className="w-full rounded border p-2" />
        </div>
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="report-end-date">End date</label>
          <input id="report-end-date" value={draftFilters.endDate} onChange={(event) => updateFilter("endDate", event.target.value)} min={draftFilters.startDate || undefined} type="date" aria-describedby={dateRangeError ? "report-date-range-error" : undefined} className="w-full rounded border p-2" />
        </div>
        {isSuperAdmin && (
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="report-recruiter">Recruiter</label>
            <select id="report-recruiter" value={draftFilters.recruiterId} onChange={(event) => updateFilter("recruiterId", event.target.value)} disabled={areSelectorsLoading || Boolean(selectorsError)} className="w-full rounded border p-2 disabled:bg-slate-100">
              <option value="">{areSelectorsLoading ? "Loading recruiters..." : "All recruiters"}</option>
              {recruiterOptions.map((recruiter) => <option key={recruiter.id} value={recruiter.id}>{recruiter.label}</option>)}
            </select>
          </div>
        )}
        {isSuperAdmin && (
          <div>
            <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="report-client">Client</label>
            <select id="report-client" value={draftFilters.clientId} onChange={(event) => updateFilter("clientId", event.target.value)} disabled={areSelectorsLoading || Boolean(selectorsError)} className="w-full rounded border p-2 disabled:bg-slate-100">
              <option value="">{areSelectorsLoading ? "Loading clients..." : "All clients"}</option>
              {clientOptions.map((client) => <option key={client.id} value={client.id}>{client.label}</option>)}
            </select>
          </div>
        )}
        <div>
          <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="report-job">Job</label>
          <select id="report-job" value={draftFilters.jobId} onChange={(event) => updateFilter("jobId", event.target.value)} disabled={areJobsLoading || Boolean(jobsError)} className="w-full rounded border p-2 disabled:bg-slate-100">
            <option value="">{areJobsLoading ? "Loading jobs..." : "All jobs"}</option>
            {jobOptions.map((job) => <option key={job.id} value={job.id}>{job.label}</option>)}
          </select>
        </div>
      </div>

      {dateRangeError && <p id="report-date-range-error" className="mt-2 text-sm text-rose-700" role="alert">{dateRangeError}</p>}
      {jobsError && <p className="mt-2 text-sm text-rose-700">Unable to load jobs: {jobsError}</p>}
      {isSuperAdmin && selectorsError && <p className="mt-2 text-sm text-rose-700">Unable to load recruiter and client filters: {selectorsError}</p>}

      <div className="mt-3 flex flex-wrap gap-3">
        <button type="button" onClick={applyFilters} disabled={Boolean(dateRangeError) || isReportLoading} className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50">{isReportLoading ? "Refreshing report..." : "Refresh report"}</button>
        <button type="button" onClick={clearFilters} disabled={isReportLoading} className="rounded border px-4 py-2 disabled:opacity-50">Clear filters</button>
        <button type="button" onClick={() => void download()} disabled={!reportData || isExporting || isReportLoading || isRefreshPending} className="rounded border px-4 py-2 disabled:opacity-50">{isExporting ? "Exporting CSV..." : "Export CSV"}</button>
      </div>

      {feedback && <p className="mt-3 text-rose-700" role="alert">{feedback}</p>}
      {reportError && reportData && <p className="mt-3 text-sm text-amber-700" role="alert">Unable to refresh the report: {reportError}. The data below may be stale.</p>}
      {reportError && !reportData && <p className="mt-3 text-rose-700" role="alert">{reportError}</p>}

      {isReportLoading && !reportData ? <LoadingSpinner label="Loading reports..." /> : reportData && <>
        <section className="mt-6 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {Object.entries({ Applications: reportData.dashboardMetrics.totalApplications, Candidates: reportData.dashboardMetrics.totalCandidates, Jobs: reportData.dashboardMetrics.totalJobs, "Active jobs": reportData.dashboardMetrics.activeJobs }).map(([label, value]) => <div key={label} className="rounded-xl border bg-white p-5"><p className="text-sm text-slate-500">{label}</p><p className="mt-2 text-3xl font-semibold">{value}</p></div>)}
        </section>

        <section className="mt-6 overflow-x-auto rounded-xl border">
          <h2 className="p-5 text-lg font-semibold">Job-wise report</h2>
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50 text-left"><th className="p-3">Job</th><th>Applications</th><th>Statuses</th></tr></thead>
            <tbody>{reportData.jdWiseReport.length ? reportData.jdWiseReport.map((item) => <tr key={item.jobId} className="border-t"><td className="p-3"><b>{item.jobTitle}</b><p>{item.jobId}</p></td><td>{item.totalApplications}</td><td>{Object.entries(item.statusCounts).filter(([, count]) => count).map(([status, count]) => `${status}: ${count}`).join(", ") || "None"}</td></tr>) : <tr className="border-t"><td colSpan={3} className="p-5 text-center text-slate-500">No job report data matches the applied filters.</td></tr>}</tbody>
          </table>
        </section>

        <section className="mt-6 overflow-x-auto rounded-xl border">
          <h2 className="p-5 text-lg font-semibold">Recruiter report</h2>
          <table className="w-full text-sm">
            <thead><tr className="bg-slate-50 text-left"><th className="p-3">Recruiter</th><th>Jobs</th><th>Applications</th><th>Selected</th><th>Rejected</th></tr></thead>
            <tbody>{reportData.recruiterReport.length ? reportData.recruiterReport.map((item) => <tr key={item.recruiterId} className="border-t"><td className="p-3">{item.recruiterName}</td><td>{item.totalJobs}</td><td>{item.totalApplications}</td><td>{item.selected}</td><td>{item.rejected}</td></tr>) : <tr className="border-t"><td colSpan={5} className="p-5 text-center text-slate-500">No recruiter report data matches the applied filters.</td></tr>}</tbody>
          </table>
        </section>
      </>}
    </main>
  );
}
