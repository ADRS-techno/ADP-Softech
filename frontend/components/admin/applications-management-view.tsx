"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState, type FormEvent } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAsyncData } from "@/hooks/use-async-data";
import {
  applicationStatusLabel,
  candidateOf,
  jobOf,
  userName,
} from "@/lib/admin-api-adapters";
import { getJobs } from "@/services/jobs.service";
import { getApplicationsPage } from "@/services/applications.service";
import type {
  ApiApplication,
  ApiJob,
  BackendApplicationStatus,
} from "@/types/api";

type Filters = {
  search: string;
  status: BackendApplicationStatus | "";
  jobId: string;
  startDate: string;
  endDate: string;
};

const initialFilters: Filters = {
  search: "",
  status: "",
  jobId: "",
  startDate: "",
  endDate: "",
};

const statuses = Object.keys(applicationStatusLabel) as BackendApplicationStatus[];
const pageSize = 10;
const emptyApplications: ApiApplication[] = [];

const inputClassName =
  "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

function applicationTone(
  status: BackendApplicationStatus,
): "neutral" | "success" | "warning" | "hold" | "danger" | "info" {
  switch (status) {
    case "new_application":
      return "neutral";
    case "resume_under_review":
      return "warning";
    case "shortlisted":
    case "technical_screening":
    case "interview_scheduled":
    case "submitted_to_client":
      return "info";
    case "selected":
    case "client_approved":
    case "hired":
      return "success";
    case "rejected":
    case "client_rejected":
      return "danger";
    case "on_hold":
      return "hold";
  }
}

function formatDate(value?: string): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not recorded"
    : date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
}

function candidateDisplay(application: ApiApplication): string {
  const candidate = candidateOf(application);
  return candidate?.fullName ?? candidate?.name ?? "Candidate details unavailable";
}

function recruiterDisplay(application: ApiApplication): string {
  const recruiter = jobOf(application)?.recruiterOwner;
  if (typeof recruiter === "object" && recruiter) return userName(recruiter);
  if (typeof recruiter === "string" && recruiter) {
    return "Assigned (name unavailable)";
  }
  return "Unassigned";
}

function StatCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: number;
  detail: string;
}) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
        {value}
      </p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </article>
  );
}

export function ApplicationsManagementView() {
  const [draftFilters, setDraftFilters] = useState(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState(initialFilters);
  const [page, setPage] = useState(1);
  const [retryCount, setRetryCount] = useState(0);
  const [pageResult, setPageResult] = useState<{
    key: string;
    applications: ApiApplication[];
    total: number;
    totalPages: number;
    error?: string;
  } | null>(null);
  const [filterError, setFilterError] = useState("");
  const requestKey = JSON.stringify({ appliedFilters, page, retryCount });

  const jobsFetcher = useCallback(() => getJobs(), []);
  const {
    data: jobs,
    isLoading: isLoadingJobs,
    error: jobsError,
  } = useAsyncData<ApiJob[]>(jobsFetcher);

  useEffect(() => {
    let cancelled = false;

    getApplicationsPage({
      search: appliedFilters.search.trim() || undefined,
      status: appliedFilters.status || undefined,
      jobId: appliedFilters.jobId || undefined,
      startDate: appliedFilters.startDate || undefined,
      endDate: appliedFilters.endDate || undefined,
      page,
      limit: pageSize,
      sortBy: "createdAt",
      sortOrder: "desc",
    })
      .then((result) => {
        if (cancelled) return;
        setPageResult({
          key: requestKey,
          applications: result.applications,
          total: result.pagination.total,
          totalPages: result.pagination.totalPages,
        });
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setPageResult({
          key: requestKey,
          applications: [],
          total: 0,
          totalPages: 0,
          error:
            cause instanceof Error
              ? cause.message
              : "Unable to load applications.",
        });
      });

    return () => {
      cancelled = true;
    };
  }, [appliedFilters, page, requestKey]);

  const currentResult =
    pageResult?.key === requestKey ? pageResult : null;
  const applications = currentResult?.applications ?? emptyApplications;
  const total = currentResult?.total ?? 0;
  const totalPages = currentResult?.totalPages ?? 0;
  const error = currentResult?.error;
  const isLoading = currentResult === null;

  const pageStats = useMemo(() => {
    const newApplications = applications.filter(
      (application) => application.status === "new_application",
    ).length;
    const shortlisted = applications.filter(
      (application) => application.status === "shortlisted",
    ).length;
    const interviews = applications.filter(
      (application) => application.status === "interview_scheduled",
    ).length;
    return { newApplications, shortlisted, interviews };
  }, [applications]);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (
      draftFilters.startDate &&
      draftFilters.endDate &&
      draftFilters.endDate < draftFilters.startDate
    ) {
      setFilterError("End date must be on or after the start date.");
      return;
    }

    setFilterError("");
    setPage(1);
    setAppliedFilters({ ...draftFilters });
  }

  function resetFilters() {
    setDraftFilters(initialFilters);
    setAppliedFilters(initialFilters);
    setFilterError("");
    setPage(1);
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
            Recruitment operations
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
            Applications
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            Review candidate submissions, linked job details, and application
            progress from the recruitment workflow.
          </p>
        </div>
        <p className="rounded-lg border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-600 shadow-sm">
          {total.toLocaleString()} matching applications
        </p>
      </header>

      <section
        aria-label="Application statistics"
        className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard label="Matching total" value={total} detail="Across current filters" />
        <StatCard label="New on this page" value={pageStats.newApplications} detail="Current result page" />
        <StatCard label="Shortlisted on this page" value={pageStats.shortlisted} detail="Current result page" />
        <StatCard label="Interviews on this page" value={pageStats.interviews} detail="Current result page" />
      </section>

      <section
        aria-labelledby="application-filters-title"
        className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
      >
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2
              className="text-base font-semibold text-slate-900"
              id="application-filters-title"
            >
              Search and filters
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Filters are applied to the backend results.
            </p>
          </div>
          <button
            className="self-start text-sm font-semibold text-blue-700 hover:text-blue-900 sm:self-auto"
            onClick={resetFilters}
            type="button"
          >
            Clear filters
          </button>
        </div>

        <form className="mt-4" onSubmit={applyFilters}>
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
            <label className="text-xs font-semibold text-slate-600 xl:col-span-2">
              Search
              <input
                className={inputClassName}
                onChange={(event) =>
                  setDraftFilters((current) => ({
                    ...current,
                    search: event.target.value,
                  }))
                }
                placeholder="Application ID, candidate, email, job"
                type="search"
                value={draftFilters.search}
              />
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Application status
              <select
                className={inputClassName}
                onChange={(event) =>
                  setDraftFilters((current) => ({
                    ...current,
                    status: event.target.value as BackendApplicationStatus | "",
                  }))
                }
                value={draftFilters.status}
              >
                <option value="">All statuses</option>
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {applicationStatusLabel[status]}
                  </option>
                ))}
              </select>
            </label>
            <label className="text-xs font-semibold text-slate-600">
              Job
              <select
                className={inputClassName}
                disabled={isLoadingJobs || Boolean(jobsError)}
                onChange={(event) =>
                  setDraftFilters((current) => ({
                    ...current,
                    jobId: event.target.value,
                  }))
                }
                value={draftFilters.jobId}
              >
                <option value="">
                  {isLoadingJobs
                    ? "Loading jobs..."
                    : jobsError
                      ? "Jobs unavailable"
                      : "All jobs"}
                </option>
                {(jobs ?? []).map((job) => (
                  <option key={job._id} value={job._id}>
                    {job.jobId} · {job.jobTitle}
                  </option>
                ))}
              </select>
            </label>
            <div className="grid grid-cols-2 gap-3">
              <label className="text-xs font-semibold text-slate-600">
                Applied from
                <input
                  className={inputClassName}
                  max={draftFilters.endDate || undefined}
                  onChange={(event) =>
                    setDraftFilters((current) => ({
                      ...current,
                      startDate: event.target.value,
                    }))
                  }
                  type="date"
                  value={draftFilters.startDate}
                />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Applied to
                <input
                  className={inputClassName}
                  min={draftFilters.startDate || undefined}
                  onChange={(event) =>
                    setDraftFilters((current) => ({
                      ...current,
                      endDate: event.target.value,
                    }))
                  }
                  type="date"
                  value={draftFilters.endDate}
                />
              </label>
            </div>
          </div>
          {filterError && (
            <p className="mt-3 text-sm text-rose-700" role="alert">
              {filterError}
            </p>
          )}
          {jobsError && (
            <p className="mt-3 text-sm text-amber-800" role="status">
              Job filter options could not be loaded: {jobsError}
            </p>
          )}
          <div className="mt-4 flex justify-end border-t border-slate-100 pt-4">
            <button
              className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60"
              disabled={isLoading}
              type="submit"
            >
              {isLoading ? "Loading..." : "Apply filters"}
            </button>
          </div>
        </form>
      </section>

      <section
        aria-labelledby="applications-list-title"
        className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="flex flex-col justify-between gap-2 border-b border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
          <div>
            <h2
              className="text-lg font-semibold text-slate-950"
              id="applications-list-title"
            >
              Application records
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {isLoading
                ? "Loading results..."
                : total === 0
                  ? "No matching applications"
                  : `Showing ${(page - 1) * pageSize + 1}–${Math.min(
                      page * pageSize,
                      total,
                    )} of ${total}`}
            </p>
          </div>
        </div>

        {isLoading ? (
          <div className="flex min-h-56 items-center justify-center">
            <LoadingSpinner label="Loading applications..." />
          </div>
        ) : error ? (
          <div className="p-6" role="alert">
            <p className="text-sm text-rose-700">
              Unable to load applications: {error}
            </p>
            <button
              className="mt-3 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              onClick={() => setRetryCount((current) => current + 1)}
              type="button"
            >
              Retry
            </button>
          </div>
        ) : applications.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <h3 className="font-semibold text-slate-900">
              {total === 0 ? "No applications found" : "No results on this page"}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              Try different filters or clear the current search.
            </p>
          </div>
        ) : (
          <>
            <div className="overflow-x-auto">
              <table className="w-full min-w-[980px] text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-5 py-3.5">Application ID</th>
                    <th className="px-4 py-3.5">Candidate</th>
                    <th className="px-4 py-3.5">Job</th>
                    <th className="px-4 py-3.5">Applied</th>
                    <th className="px-4 py-3.5">Recruiter</th>
                    <th className="px-4 py-3.5">Status</th>
                    <th className="px-5 py-3.5 text-right">Details</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100">
                  {applications.map((application) => {
                    const candidate = candidateOf(application);
                    const job = jobOf(application);
                    return (
                      <tr
                        className="align-middle hover:bg-slate-50/70"
                        key={application._id}
                      >
                        <td className="px-5 py-4">
                          <Link
                            className="font-semibold text-blue-700 hover:text-blue-900"
                            href={`/admin/applications/${application._id}`}
                          >
                            {application.applicationId}
                          </Link>
                        </td>
                        <td className="px-4 py-4">
                          <p className="font-medium text-slate-900">
                            {candidateDisplay(application)}
                          </p>
                          {candidate?.email && (
                            <p className="mt-1 text-xs text-slate-500">
                              {candidate.email}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-4">
                          <p className="font-medium text-slate-800">
                            {job?.jobTitle ?? "Job details unavailable"}
                          </p>
                          {job?.jobId && (
                            <p className="mt-1 font-mono text-xs text-slate-500">
                              {job.jobId}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-4 whitespace-nowrap text-slate-700">
                          {formatDate(application.appliedAt)}
                        </td>
                        <td className="px-4 py-4 text-slate-700">
                          {recruiterDisplay(application)}
                        </td>
                        <td className="px-4 py-4">
                          <StatusBadge
                            label={applicationStatusLabel[application.status]}
                            tone={applicationTone(application.status)}
                          />
                        </td>
                        <td className="px-5 py-4 text-right">
                          <Link
                            className="whitespace-nowrap font-semibold text-blue-700 hover:text-blue-900"
                            href={`/admin/applications/${application._id}`}
                          >
                            View details
                          </Link>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
            <div className="flex flex-col justify-between gap-3 border-t border-slate-200 px-5 py-4 sm:flex-row sm:items-center sm:px-6">
              <p className="text-sm text-slate-500">
                Page {page} of {totalPages}
              </p>
              <div className="flex gap-2">
                <button
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={page <= 1 || isLoading}
                  onClick={() => setPage((current) => Math.max(1, current - 1))}
                  type="button"
                >
                  Previous
                </button>
                <button
                  className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={page >= totalPages || isLoading}
                  onClick={() =>
                    setPage((current) => Math.min(totalPages, current + 1))
                  }
                  type="button"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </section>
    </main>
  );
}
