"use client";

import { useCallback, useEffect, useState } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { Pagination } from "@/components/ui/pagination";
import { StatusBadge } from "@/components/ui/status-badge";
import { getApplicationsPage } from "@/services/applications.service";
import {
  createClientSubmission,
  getClientSubmissions,
  updateClientSubmission,
} from "@/services/client-submissions.service";
import type {
  ClientSubmission,
  ClientSubmissionStatus,
} from "@/types/admin-workflows";
import type { ApiApplication } from "@/types/api";

const pageSize = 20;

const submissionStatuses: ClientSubmissionStatus[] = [
  "submitted",
  "in_review",
  "feedback_received",
  "client_approved",
  "client_rejected",
];

type SubmissionFormState = {
  status: ClientSubmissionStatus;
  feedback: string;
};

function referenceLabel(
  value:
    | string
    | {
        _id?: string;
        fullName?: string;
        name?: string;
        email?: string;
        companyName?: string;
        jobId?: string;
        jobTitle?: string;
      },
) {
  if (typeof value === "string") return value;
  return (
    value.fullName ??
    value.name ??
    value.companyName ??
    value.jobTitle ??
    value.jobId ??
    value.email ??
    value._id ??
    "—"
  );
}

function formatDate(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

function applicationCandidate(application: ApiApplication) {
  return referenceLabel(application.candidate);
}

function applicationJob(application: ApiApplication) {
  if (typeof application.job === "string") return application.job;
  return `${application.job.jobId} · ${application.job.jobTitle}`;
}

function submissionUpdates(
  submissions: ClientSubmission[],
): Record<string, SubmissionFormState> {
  return Object.fromEntries(
    submissions.map((submission) => [
      submission._id,
      {
        status: submission.status,
        feedback: submission.feedback ?? "",
      },
    ]),
  );
}

export function ClientSubmissionManagementView() {
  const [searchDraft, setSearchDraft] = useState("");
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [applications, setApplications] = useState<ApiApplication[]>([]);
  const [applicationTotal, setApplicationTotal] = useState(0);
  const [applicationPages, setApplicationPages] = useState(0);
  const [isLoadingApplications, setIsLoadingApplications] = useState(true);
  const [applicationError, setApplicationError] = useState("");
  const [selectedApplication, setSelectedApplication] =
    useState<ApiApplication | null>(null);
  const [submissions, setSubmissions] = useState<ClientSubmission[]>([]);
  const [submissionTotal, setSubmissionTotal] = useState(0);
  const [isLoadingSubmissions, setIsLoadingSubmissions] = useState(false);
  const [submissionError, setSubmissionError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [updates, setUpdates] = useState<
    Record<string, SubmissionFormState>
  >({});

  const loadApplications = useCallback(async () => {
    try {
      const result = await getApplicationsPage({
        search: search || undefined,
        page,
        limit: pageSize,
        sortBy: "createdAt",
        sortOrder: "desc",
      });
      setApplications(result.applications);
      setApplicationTotal(result.pagination.total);
      setApplicationPages(result.pagination.totalPages);
      setApplicationError("");
    } catch (cause) {
      setApplicationError(
        cause instanceof Error
          ? cause.message
          : "Unable to load applications.",
      );
      setApplications([]);
      setApplicationTotal(0);
      setApplicationPages(0);
    } finally {
      setIsLoadingApplications(false);
    }
  }, [page, search]);

  useEffect(() => {
    let active = true;
    async function fetchInitialApplications() {
      try {
        const result = await getApplicationsPage({
          search: search || undefined,
          page,
          limit: pageSize,
          sortBy: "createdAt",
          sortOrder: "desc",
        });
        if (!active) return;
        setApplications(result.applications);
        setApplicationTotal(result.pagination.total);
        setApplicationPages(result.pagination.totalPages);
        setApplicationError("");
      } catch (cause) {
        if (!active) return;
        setApplicationError(
          cause instanceof Error
            ? cause.message
            : "Unable to load applications.",
        );
        setApplications([]);
        setApplicationTotal(0);
        setApplicationPages(0);
      } finally {
        if (active) setIsLoadingApplications(false);
      }
    }
    void fetchInitialApplications();
    return () => {
      active = false;
    };
  }, [page, search]);

  const loadSubmissions = useCallback(async (applicationId: string) => {
    setIsLoadingSubmissions(true);
    setSubmissionError("");
    try {
      const result = await getClientSubmissions(applicationId);
      setSubmissions(result.submissions);
      setSubmissionTotal(result.pagination.total);
      setUpdates(submissionUpdates(result.submissions));
    } catch (cause) {
      setSubmissionError(
        cause instanceof Error
          ? cause.message
          : "Unable to load client submission history.",
      );
      setSubmissions([]);
      setSubmissionTotal(0);
      setUpdates({});
    } finally {
      setIsLoadingSubmissions(false);
    }
  }, []);

  function selectApplication(application: ApiApplication) {
    setSelectedApplication(application);
    setActionError("");
    setActionMessage("");
    void loadSubmissions(application._id);
  }

  function applySearch() {
    setIsLoadingApplications(true);
    setPage(1);
    setSearch(searchDraft.trim());
  }

  async function submitToClient() {
    if (!selectedApplication) return;
    setBusyAction("Submitting candidate...");
    setActionError("");
    setActionMessage("");
    try {
      await createClientSubmission(selectedApplication._id);
      setActionMessage("Candidate submitted to the client.");
      await loadSubmissions(selectedApplication._id);
    } catch (cause) {
      setActionError(
        cause instanceof Error
          ? cause.message
          : "Unable to submit this candidate to the client.",
      );
    } finally {
      setBusyAction("");
    }
  }

  async function saveSubmission(submissionId: string) {
    const form = updates[submissionId];
    if (!form) return;
    setBusyAction(`Saving ${submissionId}...`);
    setActionError("");
    setActionMessage("");
    try {
      await updateClientSubmission(submissionId, {
        status: form.status,
        feedback: form.feedback,
      });
      setActionMessage("Client submission status and feedback saved.");
      if (selectedApplication) {
        await loadSubmissions(selectedApplication._id);
      }
    } catch (cause) {
      setActionError(
        cause instanceof Error
          ? cause.message
          : "Unable to update client submission.",
      );
    } finally {
      setBusyAction("");
    }
  }

  const canSubmit = Boolean(
    selectedApplication &&
      (selectedApplication.resume || selectedApplication.resumeVersion),
  );

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 xl:px-8">
      <header className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
        <div>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">
          Recruitment CRM <span className="mx-1 text-slate-300">/</span> Client
          pipeline
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
          Client submissions
        </h1>
        <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 sm:text-base">
          Manage candidate handoffs, track client decisions, and capture
          feedback against each submitted resume version.
        </p>
        </div>
        <p className="rounded-lg border border-blue-100 bg-blue-50 px-3 py-2 text-xs font-medium text-blue-900">
          Consent and resume validation are enforced by the backend.
        </p>
      </header>

      {actionError && (
        <p
          className="mt-5 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
          role="alert"
        >
          {actionError}
        </p>
      )}
      {actionMessage && (
        <p
          className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          role="status"
        >
          {actionMessage}
        </p>
      )}

      <section aria-label="Client submission workflow summary" className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4">
        {[
          ["Applications on this page", applicationTotal],
          ["With resume (this page)", applications.filter((application) => Boolean(application.resume || application.resumeVersion)).length],
          ["Selected application", selectedApplication ? 1 : 0],
          ["Submission history", submissionTotal],
        ].map(([label, value]) => (
          <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5" key={label}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-2 text-2xl font-semibold tabular-nums text-slate-950">{value}</p>
          </article>
        ))}
      </section>

      <div className="mt-5 grid items-start gap-5 xl:grid-cols-[minmax(19rem,0.75fr)_minmax(0,1.25fr)]">
      <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm">
        <div className="border-b border-slate-100 p-4 sm:p-5">
        <h2 className="font-semibold text-slate-950">Application queue</h2>
        <p className="mt-1 text-xs text-slate-500">Choose an application to manage its client handoff.</p>
        <form
          className="mt-4 flex flex-col gap-2 sm:flex-row"
          onSubmit={(event) => {
            event.preventDefault();
            applySearch();
          }}
        >
          <label className="sr-only" htmlFor="client-submission-search">
            Search applications
          </label>
          <input
            className="min-w-0 flex-1 rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
            id="client-submission-search"
            onChange={(event) => setSearchDraft(event.currentTarget.value)}
            placeholder="Application ID, candidate, email, or job"
            value={searchDraft}
          />
          <button
            className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
            type="submit"
          >
            Search
          </button>
        </form>
        </div>

        {applicationError && (
          <div
            className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
            role="alert"
          >
            <span>{applicationError}</span>
            <button
              className="font-semibold underline"
              onClick={() => {
                setIsLoadingApplications(true);
                void loadApplications();
              }}
              type="button"
            >
              Retry
            </button>
          </div>
        )}

        {isLoadingApplications ? (
          <div className="mt-5">
            <LoadingSpinner label="Loading applications..." />
          </div>
        ) : (
          <>
            <div className="divide-y divide-slate-100 md:hidden">
              {applications.map((application) => (
                <article className={`p-4 ${selectedApplication?._id === application._id ? "bg-blue-50/60" : ""}`} key={application._id}>
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <p className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">{application.applicationId}</p>
                      <h3 className="mt-1 truncate font-semibold text-slate-900">{applicationCandidate(application)}</h3>
                      <p className="mt-1 truncate text-xs text-slate-600">{applicationJob(application)}</p>
                    </div>
                    <StatusBadge label={application.status} tone="info" />
                  </div>
                  <div className="mt-3 flex items-center justify-between gap-3">
                    <span className="text-xs text-slate-500">{application.resumeVersion ? `Resume v${application.resumeVersion}` : "Resume not linked"}</span>
                    <button
                      className="min-h-9 rounded-lg border border-slate-200 bg-white px-3 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
                      onClick={() => selectApplication(application)}
                      type="button"
                    >
                      {selectedApplication?._id === application._id ? "Selected" : "Manage"}
                    </button>
                  </div>
                </article>
              ))}
              {!applications.length && (
                <p className="px-4 py-10 text-center text-sm text-slate-500">No applications found.</p>
              )}
            </div>
            <div className="hidden overflow-x-auto md:block">
              <table className="w-full min-w-[640px] text-left text-sm">
                <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
                  <tr>
                    <th className="px-4 py-3">Application</th>
                    <th className="px-4 py-3">Candidate</th>
                    <th className="px-4 py-3">Job</th>
                    <th className="px-4 py-3">Status</th>
                    <th className="px-4 py-3">Resume</th>
                    <th className="px-4 py-3">Action</th>
                  </tr>
                </thead>
                <tbody>
                  {applications.map((application) => (
                    <tr className={`border-t border-slate-100 ${selectedApplication?._id === application._id ? "bg-blue-50/60" : "hover:bg-slate-50"}`} key={application._id}>
                      <td className="px-4 py-3 font-medium">
                        {application.applicationId}
                      </td>
                      <td className="px-4 py-3">
                        {applicationCandidate(application)}
                      </td>
                      <td className="px-4 py-3">
                        {applicationJob(application)}
                      </td>
                      <td className="px-4 py-3"><StatusBadge label={application.status} tone="info" /></td>
                      <td className="px-4 py-3">
                        {application.resumeVersion
                          ? `v${application.resumeVersion}`
                          : "Not linked"}
                      </td>
                      <td className="px-4 py-3">
                        <button
                          className="rounded-md px-2 py-1 font-semibold text-blue-700 hover:bg-blue-50 hover:text-blue-900"
                          onClick={() => selectApplication(application)}
                          type="button"
                        >
                          {selectedApplication?._id === application._id
                            ? "Selected"
                            : "Select"}
                        </button>
                      </td>
                    </tr>
                  ))}
                  {!applications.length && (
                    <tr>
                      <td
                        className="px-4 py-8 text-center text-slate-500"
                        colSpan={6}
                      >
                        No applications found.
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
              <p className="text-sm text-slate-500">
                {applicationTotal} applications
              </p>
              {applicationPages > 1 && (
                <Pagination
                  currentPage={page}
                  onPageChange={(nextPage) => {
                    setIsLoadingApplications(true);
                    setPage(nextPage);
                  }}
                  totalPages={applicationPages}
                />
              )}
            </div>
          </>
        )}
      </section>

      {selectedApplication ? (
        <section className="overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm xl:sticky xl:top-5">
          <div className="flex flex-col justify-between gap-4 border-b border-slate-100 bg-slate-50/70 p-4 sm:p-5 sm:flex-row sm:items-start">
            <div>
              <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Selected application</p>
              <h2 className="mt-1 text-lg font-semibold text-slate-950">
                {applicationCandidate(selectedApplication)} ·{" "}
                {selectedApplication.applicationId}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                {applicationJob(selectedApplication)} · Application status:{" "}
                {selectedApplication.status}
              </p>
              <p className="mt-1 text-xs text-slate-500">
                The backend verifies candidate consent for client sharing,
                resume-version validity, and duplicate submissions.
              </p>
            </div>
            <button
              className="shrink-0 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!canSubmit || Boolean(busyAction)}
              onClick={() => void submitToClient()}
              type="button"
            >
              {busyAction || "Submit current resume to client"}
            </button>
          </div>
          {!canSubmit && (
            <p className="mt-3 text-sm text-amber-800">
              Link a resume version to this application before submission.
            </p>
          )}

          {submissionError && (
            <div
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
              role="alert"
            >
              <span>{submissionError}</span>
              <button
                className="font-semibold underline"
                onClick={() =>
                  void loadSubmissions(selectedApplication._id)
                }
                type="button"
              >
                Retry
              </button>
            </div>
          )}

          <div className="p-4 sm:p-5">
          <h3 className="font-semibold text-slate-900">
            Submission history ({submissionTotal})
          </h3>
          {isLoadingSubmissions ? (
            <div className="mt-4">
              <LoadingSpinner label="Loading client submission history..." />
            </div>
          ) : submissions.length ? (
            <div className="mt-4 space-y-4">
              {submissions.map((submission) => {
                const form = updates[submission._id] ?? {
                  status: submission.status,
                  feedback: submission.feedback ?? "",
                };
                return (
                  <article
                    className="rounded-xl border border-slate-200 p-4 shadow-sm"
                    key={submission._id}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div>
                        <p className="font-semibold text-slate-900">
                          {referenceLabel(submission.client)} · Resume v
                          {submission.resumeVersion}
                        </p>
                        <p className="mt-1 text-xs text-slate-500">
                          Submitted {formatDate(submission.submittedAt)} ·{" "}
                          {referenceLabel(submission.recruiter)}
                        </p>
                      </div>
                      <StatusBadge label={submission.status} tone="info" />
                    </div>
                    <div className="mt-4 grid gap-3 sm:grid-cols-[minmax(12rem,0.7fr)_minmax(0,1.3fr)_auto] sm:items-end">
                      <label className="text-sm font-medium text-slate-700">
                        Status
                        <select
                          className="mt-1.5 block min-h-10 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                          onChange={(event) =>
                            setUpdates((current) => ({
                              ...current,
                              [submission._id]: {
                                ...form,
                                status: event.currentTarget
                                  .value as ClientSubmissionStatus,
                              },
                            }))
                          }
                          value={form.status}
                        >
                          {submissionStatuses.map((status) => (
                            <option key={status} value={status}>
                              {status.replaceAll("_", " ")}
                            </option>
                          ))}
                        </select>
                      </label>
                      <label className="text-sm font-medium text-slate-700">
                        Client feedback
                        <textarea
                          className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                          maxLength={2000}
                          onChange={(event) =>
                            setUpdates((current) => ({
                              ...current,
                              [submission._id]: {
                                ...form,
                                feedback: event.currentTarget.value,
                              },
                            }))
                          }
                          rows={2}
                          value={form.feedback}
                        />
                      </label>
                      <button
                        className="min-h-10 rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50 disabled:opacity-50"
                        disabled={Boolean(busyAction)}
                        onClick={() => void saveSubmission(submission._id)}
                        type="button"
                      >
                        {busyAction === `Saving ${submission._id}...`
                          ? "Saving..."
                          : "Save update"}
                      </button>
                    </div>
                    {submission.statusHistory.length > 0 && (
                      <details className="mt-4">
                        <summary className="cursor-pointer text-sm font-medium text-blue-700">
                          View status history
                        </summary>
                        <ul className="mt-2 space-y-2 text-xs text-slate-600">
                          {submission.statusHistory.map((entry, index) => (
                            <li key={`${entry.changedAt}-${index}`}>
                              {formatDate(entry.changedAt)} · {entry.status}
                              {entry.feedback ? ` · ${entry.feedback}` : ""}
                            </li>
                          ))}
                        </ul>
                      </details>
                    )}
                  </article>
                );
              })}
            </div>
          ) : (
            <p className="mt-3 rounded-xl border border-dashed border-slate-300 px-4 py-8 text-center text-sm text-slate-500">
              No client submissions are recorded for this application.
            </p>
          )}
          </div>
        </section>
      ) : (
        <aside className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center shadow-sm">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-blue-50 text-lg font-bold text-blue-800">
            →
          </span>
          <h2 className="mt-4 font-semibold text-slate-950">
            Select an application
          </h2>
          <p className="mt-2 max-w-sm text-sm leading-6 text-slate-500">
            Choose a candidate from the application queue to submit a resume
            version, review client feedback, and track status history.
          </p>
        </aside>
      )}
      </div>
    </main>
  );
}
