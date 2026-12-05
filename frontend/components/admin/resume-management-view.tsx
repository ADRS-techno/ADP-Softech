"use client";

import Link from "next/link";
import {
  useCallback,
  useEffect,
  useMemo,
  useState,
  type ChangeEvent,
  type FormEvent,
} from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { Pagination } from "@/components/ui/pagination";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAsyncData } from "@/hooks/use-async-data";
import {
  applicationStatusLabel,
  candidateOf,
  jobOf,
} from "@/lib/admin-api-adapters";
import {
  getCandidateResumes,
  getResumeDownloadUrl,
  uploadCandidateResume,
} from "@/services/admin-management.service";
import { getApplicationsPage } from "@/services/applications.service";
import { getJobs } from "@/services/jobs.service";
import { ApiClientError } from "@/services/api-client";
import { useAuth } from "@/hooks/use-auth";
import type {
  ApiApplication,
  ApiApplicationResume,
  ApiJob,
  ApiResume,
  BackendApplicationStatus,
} from "@/types/api";

const pageSize = 20;
const maxResumeBytes = 10 * 1024 * 1024;
const objectIdPattern = /^[a-fA-F0-9]{24}$/;

const acceptedMimeTypes: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

type Filters = {
  search: string;
  status: BackendApplicationStatus | "";
  jobId: string;
  startDate: string;
  endDate: string;
};

type ApplicationResult = {
  key: string;
  applications: ApiApplication[];
  total: number;
  page: number;
  totalPages: number;
  error?: string;
};

type SelectedTarget = {
  candidateId: string;
  applicationId?: string;
  application?: ApiApplication;
};

const initialFilters: Filters = {
  search: "",
  status: "",
  jobId: "",
  startDate: "",
  endDate: "",
};

const statuses = Object.keys(applicationStatusLabel) as BackendApplicationStatus[];

const inputClassName =
  "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

function getResumeId(resume?: string | ApiApplication["resume"]): string | undefined {
  if (typeof resume === "string") return resume;
  return resume?._id;
}

function isResumeLinkedToApplication(
  application: ApiApplication | undefined,
  resumeId: string,
): boolean {
  if (!application) return false;
  return (
    getResumeId(application.resume) === resumeId ||
    (application.submissionHistory ?? []).some(
      (submission) => getResumeId(submission.resume) === resumeId,
    )
  );
}

function getResumeFromApplication(
  application: ApiApplication,
): ApiApplicationResume | undefined {
  if (!application.resume || typeof application.resume === "string") return undefined;
  return application.resume;
}

function getApplicationCandidateId(application: ApiApplication): string | undefined {
  return typeof application.candidate === "string"
    ? application.candidate
    : application.candidate?._id;
}

function getCandidateName(application: ApiApplication): string {
  const candidate = candidateOf(application);
  return candidate?.fullName ?? candidate?.name ?? "Candidate details unavailable";
}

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

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

function describeResumeError(error: unknown, fallback: string): string {
  if (error instanceof ApiClientError) {
    if (error.status === 401) return "Sign in to an authorized account to access these records.";
    if (error.status === 403) return "You do not have permission to access this resume.";
    if (error.status === 404) return "The selected candidate or resume could not be found.";
    if (error.status === 413) return "The resume file must be 10 MB or smaller.";
    return error.message || fallback;
  }
  return error instanceof Error ? error.message : fallback;
}

function validateResumeFile(file: File): string | null {
  const extensionIndex = file.name.lastIndexOf(".");
  const extension =
    extensionIndex > 0
      ? file.name.slice(extensionIndex + 1).toLowerCase()
      : undefined;
  const expectedMimeType = extension ? acceptedMimeTypes[extension] : undefined;

  if (!expectedMimeType) return "Choose a PDF, DOC or DOCX resume file.";
  if (file.size === 0) return "The selected file is empty.";
  if (file.size > maxResumeBytes) return "Resume files must be 10 MB or smaller.";
  if (file.type !== expectedMimeType) {
    return "The file extension and file type do not match. Choose a valid PDF, DOC or DOCX file.";
  }
  return null;
}

function StatCard({
  label,
  value,
  detail,
}: {
  label: string;
  value: number | null;
  detail: string;
}) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
        {value === null ? "—" : value.toLocaleString()}
      </p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </article>
  );
}

export function ResumeManagementView() {
  const [draftFilters, setDraftFilters] = useState(initialFilters);
  const [appliedFilters, setAppliedFilters] = useState(initialFilters);
  const [page, setPage] = useState(1);
  const [reloadCount, setReloadCount] = useState(0);
  const [result, setResult] = useState<ApplicationResult | null>(null);
  const [filterError, setFilterError] = useState("");
  const [candidateIdInput, setCandidateIdInput] = useState("");
  const [candidateIdError, setCandidateIdError] = useState("");
  const [selectedTarget, setSelectedTarget] = useState<SelectedTarget | null>(null);
  const requestKey = JSON.stringify({ appliedFilters, page, reloadCount });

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
      .then((response) => {
        if (cancelled) return;
        setResult({
          key: requestKey,
          applications: response.applications,
          total: response.pagination.total,
          page: response.pagination.page,
          totalPages: response.pagination.totalPages,
        });
      })
      .catch((cause: unknown) => {
        if (cancelled) return;
        setResult({
          key: requestKey,
          applications: [],
          total: 0,
          page,
          totalPages: 0,
          error: describeResumeError(cause, "Unable to load application records."),
        });
      });

    return () => {
      cancelled = true;
    };
  }, [appliedFilters, page, requestKey]);

  const currentResult = result?.key === requestKey ? result : null;
  const applications = currentResult?.applications ?? [];
  const total = currentResult?.total ?? 0;
  const totalPages = currentResult?.totalPages ?? 0;
  const isLoading = currentResult === null;
  const applicationError = currentResult?.error;
  const linkedResumeCount = applications.filter((application) =>
    Boolean(application.resume),
  ).length;
  const hasApplicationData = Boolean(currentResult && !applicationError);

  function applyFilters(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (draftFilters.search.trim().length > 100) {
      setFilterError("Search must be 100 characters or fewer.");
      return;
    }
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

  function clearFilters() {
    setDraftFilters(initialFilters);
    setAppliedFilters(initialFilters);
    setFilterError("");
    setPage(1);
  }

  function selectApplication(application: ApiApplication) {
    const candidateId = getApplicationCandidateId(application);
    if (!candidateId) return;
    setSelectedTarget({
      candidateId,
      applicationId: application._id,
      application,
    });
    setCandidateIdInput(candidateId);
    setCandidateIdError("");
  }

  function loadCandidateById(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const candidateId = candidateIdInput.trim();
    if (!objectIdPattern.test(candidateId)) {
      setCandidateIdError("Enter a valid 24-character Candidate ObjectId.");
      return;
    }

    setCandidateIdError("");
    setSelectedTarget({ candidateId });
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
            Recruitment operations
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
            Resume Management
          </h1>
          <p className="mt-2 max-w-3xl text-sm leading-6 text-slate-600 sm:text-base">
            Search real application records and manage the associated candidate
            resume versions. Resume files remain private and are retrieved using
            the existing secure download API.
          </p>
        </div>
      </header>

      <div className="mt-5 rounded-xl border border-blue-100 bg-blue-50 px-4 py-3 text-sm leading-6 text-blue-950">
        The backend does not expose a global candidate or resume-list endpoint.
        This listing uses paginated applications; selecting a candidate loads
        their accessible resume versions. The Candidate ObjectId option remains
        available when a candidate is not present in the current application results.
      </div>

      <section
        aria-label="Resume management statistics"
        className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-3"
      >
        <StatCard
          label="Matching applications"
          value={hasApplicationData ? total : null}
          detail={
            isLoading
              ? "Loading..."
              : applicationError
                ? "Unavailable"
                : "For current server-side filters"
          }
        />
        <StatCard
          label="Linked resumes on this page"
          value={hasApplicationData ? linkedResumeCount : null}
          detail="Current page only"
        />
        <StatCard
          label="Applications on this page"
          value={hasApplicationData ? applications.length : null}
          detail="Current page of search results"
        />
      </section>

      <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-semibold text-slate-950">
              Find a candidate or application
            </h2>
            <p className="mt-1 text-xs text-slate-500">
              Search matches application ID, candidate name/email/phone, or job
              title/ID.
            </p>
          </div>
          <button
            className="self-start text-sm font-semibold text-blue-700 hover:text-blue-900 sm:self-auto"
            onClick={clearFilters}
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
                maxLength={120}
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
              Job filters could not be loaded: {jobsError}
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

        <div className="mt-4 border-t border-slate-100 pt-4">
          {isLoading ? (
            <div className="flex min-h-48 items-center justify-center">
              <LoadingSpinner label="Loading applications..." />
            </div>
          ) : applicationError ? (
            <div className="rounded-lg border border-rose-200 bg-rose-50 p-4" role="alert">
              <p className="text-sm text-rose-800">
                Unable to load applications: {applicationError}
              </p>
              <button
                className="mt-3 rounded-lg border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-100"
                onClick={() => setReloadCount((current) => current + 1)}
                type="button"
              >
                Retry
              </button>
            </div>
          ) : applications.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 px-5 py-12 text-center">
              <h3 className="font-semibold text-slate-900">
                No applications found
              </h3>
              <p className="mt-1 text-sm text-slate-500">
                Adjust your search or filters to try again.
              </p>
            </div>
          ) : (
            <>
              <p className="mb-3 text-sm text-slate-500">
                Showing {Math.min((page - 1) * pageSize + 1, total)}–
                {Math.min(page * pageSize, total)} of {total} applications
              </p>
              <div className="overflow-x-auto rounded-xl border border-slate-200">
                <table className="w-full min-w-[980px] text-left text-sm">
                  <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                    <tr>
                      <th className="px-4 py-3">Candidate</th>
                      <th className="px-4 py-3">Resume</th>
                      <th className="px-4 py-3">Linked job</th>
                      <th className="px-4 py-3">Application</th>
                      <th className="px-4 py-3">Applied</th>
                      <th className="px-4 py-3">Status</th>
                      <th className="px-4 py-3 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100">
                    {applications.map((application) => {
                      const candidate = candidateOf(application);
                      const job = jobOf(application);
                      const resume = getResumeFromApplication(application);
                      const hasResume = Boolean(application.resume);
                      const isSelected =
                        selectedTarget?.applicationId === application._id;
                      return (
                        <tr
                          className={isSelected ? "bg-blue-50/60" : "hover:bg-slate-50/70"}
                          key={application._id}
                        >
                          <td className="px-4 py-4">
                            <p className="font-semibold text-slate-900">
                              {getCandidateName(application)}
                            </p>
                            <p className="mt-1 text-xs text-slate-500">
                              {candidate?.email ?? "Candidate email unavailable"}
                            </p>
                            {(candidate?.currentLocation ?? candidate?.location) && (
                              <p className="mt-1 text-xs text-slate-500">
                                {candidate.currentLocation ?? candidate.location}
                              </p>
                            )}
                          </td>
                          <td className="px-4 py-4">
                            {resume ? (
                              <>
                                <p className="max-w-56 truncate font-medium text-slate-800">
                                  {resume.originalFileName}
                                </p>
                                <p className="mt-1 text-xs text-slate-500">
                                  v{resume.version} · {formatFileSize(resume.fileSize)}
                                </p>
                              </>
                            ) : hasResume ? (
                              <span className="text-sm text-slate-600">
                                Linked resume details unavailable
                                {application.resumeVersion
                                  ? ` · v${application.resumeVersion}`
                                  : ""}
                              </span>
                            ) : (
                              <span className="text-sm text-slate-500">
                                No resume linked
                              </span>
                            )}
                          </td>
                          <td className="px-4 py-4">
                            <p className="font-medium text-slate-800">
                              {job?.jobTitle ?? "Job details unavailable"}
                            </p>
                            <p className="mt-1 font-mono text-xs text-slate-500">
                              {job?.jobId ?? "Job ID unavailable"}
                            </p>
                          </td>
                          <td className="px-4 py-4">
                            <Link
                              className="font-semibold text-blue-700 hover:text-blue-900"
                              href={`/admin/applications/${application._id}`}
                            >
                              {application.applicationId}
                            </Link>
                          </td>
                          <td className="whitespace-nowrap px-4 py-4 text-slate-700">
                            {formatDate(application.appliedAt)}
                          </td>
                          <td className="px-4 py-4">
                            <StatusBadge
                              label={applicationStatusLabel[application.status]}
                              tone={applicationTone(application.status)}
                            />
                          </td>
                          <td className="px-4 py-4 text-right">
                            <button
                              className="whitespace-nowrap rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-white"
                              disabled={!getApplicationCandidateId(application)}
                              onClick={() => selectApplication(application)}
                              type="button"
                            >
                              {isSelected ? "Selected" : "Manage resumes"}
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
              {totalPages > 1 && (
                <div className="mt-4">
                  <Pagination
                    currentPage={page}
                    onPageChange={setPage}
                    totalPages={totalPages}
                  />
                </div>
              )}
            </>
          )}
        </div>
      </section>

      <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
        <h2 className="text-base font-semibold text-slate-950">
          Open by Candidate ObjectId
        </h2>
        <p className="mt-1 text-sm text-slate-500">
          Use this when the candidate is not available in the current application results.
        </p>
        <form
          className="mt-3 flex flex-col gap-3 sm:flex-row sm:items-end"
          onSubmit={loadCandidateById}
        >
          <label className="block flex-1 text-xs font-semibold text-slate-600">
            Candidate ObjectId
            <input
              aria-describedby={candidateIdError ? "resume-candidate-id-error" : undefined}
              aria-invalid={Boolean(candidateIdError)}
              className={inputClassName}
              id="resume-candidate-id"
              onChange={(event) => {
                setCandidateIdInput(event.target.value);
                setCandidateIdError("");
              }}
              placeholder="24-character MongoDB Candidate ObjectId"
              value={candidateIdInput}
            />
          </label>
          <button
            className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            type="submit"
          >
            Load candidate resumes
          </button>
        </form>
        {candidateIdError && (
          <p
            className="mt-2 text-sm text-rose-700"
            id="resume-candidate-id-error"
            role="alert"
          >
            {candidateIdError}
          </p>
        )}
      </section>

      {selectedTarget && (
        <CandidateResumeVersions
          key={`${selectedTarget.candidateId}-${selectedTarget.applicationId ?? "candidate"}`}
          onUploaded={() => setReloadCount((current) => current + 1)}
          target={selectedTarget}
        />
      )}
    </main>
  );
}

function CandidateResumeVersions({
  target,
  onUploaded,
}: {
  target: SelectedTarget;
  onUploaded: () => void;
}) {
  const { user } = useAuth("admin");
  const [feedback, setFeedback] = useState("");
  const [feedbackError, setFeedbackError] = useState("");
  const [uploading, setUploading] = useState(false);
  const [downloadingId, setDownloadingId] = useState("");
  const [preview, setPreview] = useState<{
    url: string;
    fileName: string;
  } | null>(null);
  const [fileSearch, setFileSearch] = useState("");
  const [fileType, setFileType] = useState<"all" | "pdf" | "word">("all");
  const [uploadedAfter, setUploadedAfter] = useState("");
  const [uploadedBefore, setUploadedBefore] = useState("");

  const fetchResumes = useCallback(
    () => getCandidateResumes(target.candidateId),
    [target.candidateId],
  );
  const { data, isLoading, error, setData, refetch } =
    useAsyncData<ApiResume[]>(fetchResumes);

  const visibleResumes = useMemo(
    () =>
      (data ?? []).filter((resume) => {
        const searchMatches = resume.originalFileName
          .toLowerCase()
          .includes(fileSearch.trim().toLowerCase());
        const isPdf = resume.mimeType === "application/pdf";
        const typeMatches =
          fileType === "all" ||
          (fileType === "pdf" && isPdf) ||
          (fileType === "word" && !isPdf);
        const uploadedDate = resume.uploadedAt.slice(0, 10);
        const afterMatches = !uploadedAfter || uploadedDate >= uploadedAfter;
        const beforeMatches = !uploadedBefore || uploadedDate <= uploadedBefore;
        return searchMatches && typeMatches && afterMatches && beforeMatches;
      }),
    [data, fileSearch, fileType, uploadedAfter, uploadedBefore],
  );

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    if (!file) return;

    const validationError = validateResumeFile(file);
    if (validationError) {
      setFeedbackError(validationError);
      setFeedback("");
      input.value = "";
      return;
    }

    if (
      user?.role === "recruiter" &&
      !target.applicationId
    ) {
      setFeedbackError(
        "Select an application before uploading. Recruiter uploads must be linked to an application.",
      );
      setFeedback("");
      input.value = "";
      return;
    }

    setUploading(true);
    setFeedback("");
    setFeedbackError("");
    try {
      await uploadCandidateResume(
        target.candidateId,
        file,
        target.applicationId,
      );
      onUploaded();
      try {
        const updatedResumes = await getCandidateResumes(target.candidateId);
        // Updating the hook state keeps the current candidate view in place.
        setData(updatedResumes);
        setFeedback("Resume uploaded and version history refreshed.");
      } catch (cause) {
        setFeedback(
          `Resume uploaded, but version history could not be refreshed: ${describeResumeError(
            cause,
            "Please reload the resume list.",
          )}`,
        );
      }
    } catch (cause) {
      setFeedbackError(
        describeResumeError(cause, "Unable to upload the resume."),
      );
    } finally {
      setUploading(false);
      input.value = "";
    }
  }

  async function prepareDownload(resume: ApiResume, shouldPreview: boolean) {
    const id = resume._id ?? resume.id;
    if (!id) {
      setFeedbackError("The resume ID is missing from the backend response.");
      return;
    }

    setDownloadingId(id);
    setFeedback("");
    setFeedbackError("");
    try {
      const url = await getResumeDownloadUrl(target.candidateId, id);
      if (shouldPreview && resume.mimeType === "application/pdf") {
        setPreview({ url, fileName: resume.originalFileName });
      } else {
        window.location.assign(url);
      }
    } catch (cause) {
      setFeedbackError(
        describeResumeError(cause, "Unable to prepare the secure resume link."),
      );
    } finally {
      setDownloadingId("");
    }
  }

  const application = target.application;
  const candidate = application ? candidateOf(application) : undefined;
  const job = application ? jobOf(application) : undefined;
  const loadError = error
    ? describeResumeError(error, "Unable to load resume versions.")
    : "";

  return (
    <section
      aria-labelledby="candidate-resume-history-title"
      className="mt-6 rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
    >
      <div className="flex flex-col justify-between gap-4 border-b border-slate-100 pb-5 sm:flex-row sm:items-start">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.14em] text-blue-700">
            Candidate resume record
          </p>
          <h2
            className="mt-1 text-xl font-semibold text-slate-950"
            id="candidate-resume-history-title"
          >
            {candidate?.fullName ?? candidate?.name ?? "Candidate"}
          </h2>
          <p className="mt-1 break-all font-mono text-xs text-slate-500">
            Candidate ID: {target.candidateId}
          </p>
        </div>
        <label className="inline-flex cursor-pointer items-center justify-center rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 has-[:disabled]:cursor-wait has-[:disabled]:opacity-70">
          {uploading ? "Uploading..." : "Upload new version"}
          <input
            accept=".pdf,.doc,.docx"
            className="sr-only"
            disabled={uploading}
            onChange={upload}
            type="file"
          />
        </label>
      </div>

      {application && (
        <div className="mt-4 grid gap-4 rounded-xl bg-slate-50 p-4 sm:grid-cols-2 lg:grid-cols-4">
          <InfoField label="Email" value={candidate?.email} />
          <InfoField
            label="Location"
            value={candidate?.currentLocation ?? candidate?.location}
          />
          <InfoField
            label="Experience"
            value={
              candidate?.totalExperience === undefined
                ? undefined
                : `${candidate.totalExperience} years`
            }
          />
          <InfoField
            label="Linked application"
            value={application.applicationId}
            href={`/admin/applications/${application._id}`}
          />
          <InfoField label="Linked job" value={job?.jobTitle} />
          <InfoField label="Job ID" value={job?.jobId} />
          {candidate?.primarySkills?.length ? (
            <div className="sm:col-span-2">
              <dt className="text-xs font-medium text-slate-500">Primary skills</dt>
              <dd className="mt-1 flex flex-wrap gap-1.5">
                {candidate.primarySkills.map((skill) => (
                  <span
                    className="rounded-full bg-white px-2.5 py-1 text-xs font-medium text-slate-700"
                    key={skill}
                  >
                    {skill}
                  </span>
                ))}
              </dd>
            </div>
          ) : null}
        </div>
      )}

      {feedbackError && (
        <p
          className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-3 py-2.5 text-sm text-rose-800"
          role="alert"
        >
          {feedbackError}
        </p>
      )}
      {feedback && (
        <p
          className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800"
          role="status"
        >
          {feedback}
        </p>
      )}

      <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <label className="text-xs font-semibold text-slate-600 lg:col-span-2">
          Search versions
          <input
            className={inputClassName}
            onChange={(event) => setFileSearch(event.target.value)}
            placeholder="Search resume filename"
            type="search"
            value={fileSearch}
          />
        </label>
        <label className="text-xs font-semibold text-slate-600">
          File type
          <select
            className={inputClassName}
            onChange={(event) =>
              setFileType(event.target.value as "all" | "pdf" | "word")
            }
            value={fileType}
          >
            <option value="all">All file types</option>
            <option value="pdf">PDF</option>
            <option value="word">Word documents</option>
          </select>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="text-xs font-semibold text-slate-600">
            Uploaded from
            <input
              className={inputClassName}
              max={uploadedBefore || undefined}
              onChange={(event) => setUploadedAfter(event.target.value)}
              type="date"
              value={uploadedAfter}
            />
          </label>
          <label className="text-xs font-semibold text-slate-600">
            Uploaded to
            <input
              className={inputClassName}
              min={uploadedAfter || undefined}
              onChange={(event) => setUploadedBefore(event.target.value)}
              type="date"
              value={uploadedBefore}
            />
          </label>
        </div>
      </div>

      <div className="mt-5">
        {isLoading ? (
          <div className="flex min-h-40 items-center justify-center">
            <LoadingSpinner label="Loading resume versions..." />
          </div>
        ) : loadError ? (
          <div className="rounded-lg border border-rose-200 bg-rose-50 p-4" role="alert">
            <p className="text-sm text-rose-800">{loadError}</p>
            <button
              className="mt-3 rounded-lg border border-rose-300 px-3 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-100"
              onClick={() => void refetch()}
              type="button"
            >
              Retry
            </button>
          </div>
        ) : data?.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-5 py-12 text-center">
            <h3 className="font-semibold text-slate-900">No resumes uploaded</h3>
            <p className="mt-1 text-sm text-slate-500">
              There are no accessible resume versions for this candidate.
            </p>
          </div>
        ) : visibleResumes.length === 0 ? (
          <div className="rounded-xl border border-dashed border-slate-300 px-5 py-10 text-center">
            <p className="font-semibold text-slate-900">No matching versions</p>
            <p className="mt-1 text-sm text-slate-500">
              Clear or adjust the version filters.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto rounded-xl border border-slate-200">
            <table className="w-full min-w-[780px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-4 py-3">Resume file</th>
                  <th className="px-4 py-3">Version</th>
                  <th className="px-4 py-3">File details</th>
                  <th className="px-4 py-3">Uploaded</th>
                  <th className="px-4 py-3 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {visibleResumes.map((resume) => {
                  const resumeId = resume._id ?? resume.id;
                  const isCurrent =
                  application?.resumeVersion === resume.version &&
                  getResumeId(application.resume) === resumeId;
                  const detailHref = resumeId
                    ? `/admin/resumes/${encodeURIComponent(resumeId)}?candidateId=${encodeURIComponent(
                        target.candidateId,
                      )}${
                      target.applicationId &&
                      isResumeLinkedToApplication(application, resumeId)
                          ? `&applicationId=${encodeURIComponent(target.applicationId)}`
                          : ""
                      }`
                    : undefined;
                  return (
                    <tr className="align-middle" key={resumeId ?? `${resume.version}-${resume.originalFileName}`}>
                      <td className="px-4 py-4">
                        {detailHref ? (
                          <Link
                            className="break-all font-semibold text-blue-700 hover:text-blue-900"
                            href={detailHref}
                          >
                            {resume.originalFileName}
                          </Link>
                        ) : (
                          <p className="break-all font-semibold text-slate-800">
                            {resume.originalFileName}
                          </p>
                        )}
                        <p className="mt-1 text-xs text-slate-500">
                          {resume.mimeType}
                        </p>
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex items-center gap-2">
                          <span className="font-semibold text-slate-800">
                            v{resume.version}
                          </span>
                          {isCurrent && <StatusBadge label="Current" tone="success" />}
                        </div>
                      </td>
                      <td className="px-4 py-4 text-slate-700">
                        {formatFileSize(resume.fileSize)}
                      </td>
                      <td className="whitespace-nowrap px-4 py-4 text-slate-700">
                        {formatDate(resume.uploadedAt)}
                      </td>
                      <td className="px-4 py-4">
                        <div className="flex justify-end gap-2">
                          {resume.mimeType === "application/pdf" && (
                            <button
                              className="rounded-lg border border-slate-300 px-3 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-50"
                              disabled={!resumeId || downloadingId === resumeId}
                              onClick={() => void prepareDownload(resume, true)}
                              type="button"
                            >
                              Preview
                            </button>
                          )}
                          <button
                            className="rounded-lg bg-blue-700 px-3 py-2 text-xs font-semibold text-white hover:bg-blue-800 disabled:opacity-50"
                            disabled={!resumeId || downloadingId === resumeId}
                            onClick={() => void prepareDownload(resume, false)}
                            type="button"
                          >
                            {downloadingId === resumeId ? "Preparing..." : "Download"}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {preview && (
        <div
          aria-label={`Preview ${preview.fileName}`}
          aria-modal="true"
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 p-3 sm:p-6"
          onClick={() => setPreview(null)}
          role="dialog"
        >
          <section
            className="flex max-h-[94vh] w-full max-w-6xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl"
            onClick={(event) => event.stopPropagation()}
          >
            <header className="flex items-center justify-between gap-4 border-b border-slate-200 px-4 py-3 sm:px-6">
              <div className="min-w-0">
                <h3 className="truncate font-semibold text-slate-950">
                  {preview.fileName}
                </h3>
                <p className="mt-0.5 text-xs text-slate-500">
                  Private PDF preview · secure link is temporary
                </p>
              </div>
              <button
                aria-label="Close resume preview"
                className="shrink-0 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                onClick={() => setPreview(null)}
                type="button"
              >
                Close
              </button>
            </header>
            <iframe
              className="min-h-[65vh] flex-1 bg-slate-100"
              src={preview.url}
              title={`PDF preview of ${preview.fileName}`}
            />
            <footer className="border-t border-slate-200 px-4 py-3 text-right sm:px-6">
              <a
                className="text-sm font-semibold text-blue-700 hover:text-blue-900"
                href={preview.url}
                rel="noreferrer"
                target="_blank"
              >
                Open PDF in a new tab
              </a>
            </footer>
          </section>
        </div>
      )}
    </section>
  );
}

function InfoField({
  label,
  value,
  href,
}: {
  label: string;
  value?: string;
  href?: string;
}) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-slate-800">
        {href && value ? (
          <Link className="text-blue-700 hover:text-blue-900" href={href}>
            {value}
          </Link>
        ) : (
          value || "Not provided"
        )}
      </dd>
    </div>
  );
}
