"use client";

import Link from "next/link";
import {
  useCallback,
  useState,
  type FormEvent,
  type ReactNode,
} from "react";
import { useAsyncData } from "@/hooks/use-async-data";
import {
  applicationStatusLabel,
  candidateOf,
  jobOf,
  userName,
} from "@/lib/admin-api-adapters";
import {
  addApplicationNote,
  getApplicationById,
  getApplicationNotes,
  getApplicationStatusHistory,
  updateApplicationStatus,
} from "@/services/applications.service";
import { getResumeDownloadUrl } from "@/services/admin-management.service";
import type {
  ApiApplication,
  ApiApplicationNote,
  ApiApplicationStatusHistory,
  BackendApplicationStatus,
} from "@/types/api";
import { StatusBadge } from "@/components/ui/status-badge";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

type ApplicationDetailData = {
  application: ApiApplication;
  notes: ApiApplicationNote[];
  history: ApiApplicationStatusHistory[];
};

const statuses = Object.keys(applicationStatusLabel) as BackendApplicationStatus[];

const statusTone = (
  status: BackendApplicationStatus,
): "neutral" | "success" | "warning" | "hold" | "danger" | "info" => {
  if (status === "new_application") return "neutral";
  if (status === "resume_under_review") return "warning";
  if (status === "shortlisted" || status === "technical_screening" || status === "interview_scheduled" || status === "submitted_to_client") return "info";
  if (status === "selected" || status === "client_approved" || status === "hired") return "success";
  if (status === "rejected" || status === "client_rejected") return "danger";
  return "hold";
};

function formatDate(value?: string): string {
  if (!value) return "Not recorded";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not recorded"
    : date.toLocaleString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      });
}

function displayValue(value?: string | number | null): string {
  return value === undefined || value === null || value === ""
    ? "Not provided"
    : String(value);
}

function recruiterName(application: ApiApplication): string {
  const recruiter = jobOf(application)?.recruiterOwner;
  if (typeof recruiter === "object" && recruiter) return userName(recruiter);
  return recruiter ? "Assigned (name unavailable)" : "Unassigned";
}

function SectionCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-base font-semibold text-slate-950">{title}</h2>
      {children}
    </section>
  );
}

export function ApplicationDetailView({
  applicationId: id,
}: {
  applicationId: string;
}) {
  const fetcher = useCallback(async (): Promise<ApplicationDetailData> => {
    const [application, notes, history] = await Promise.all([
      getApplicationById(id),
      getApplicationNotes(id),
      getApplicationStatusHistory(id),
    ]);
    return { application, notes, history };
  }, [id]);

  const { data, error, isLoading, refetch } =
    useAsyncData<ApplicationDetailData>(fetcher);
  const [nextStatus, setNextStatus] = useState<BackendApplicationStatus | "">("");
  const [statusRemarks, setStatusRemarks] = useState("");
  const [noteText, setNoteText] = useState("");
  const [isSavingStatus, setIsSavingStatus] = useState(false);
  const [isSavingNote, setIsSavingNote] = useState(false);
  const [isDownloadingResume, setIsDownloadingResume] = useState(false);
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");

  async function saveStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!nextStatus || !data) return;

    setIsSavingStatus(true);
    setActionError("");
    setActionMessage("");
    try {
      await updateApplicationStatus(id, nextStatus, statusRemarks.trim() || undefined);
      setNextStatus("");
      setStatusRemarks("");
      setActionMessage("Application status updated.");
      await refetch();
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : "Unable to update application status.",
      );
    } finally {
      setIsSavingStatus(false);
    }
  }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const note = noteText.trim();
    if (!note) {
      setActionError("Enter a note before saving.");
      return;
    }

    setIsSavingNote(true);
    setActionError("");
    setActionMessage("");
    try {
      await addApplicationNote(id, note);
      setNoteText("");
      setActionMessage("Recruiter note added.");
      await refetch();
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : "Unable to add recruiter note.",
      );
    } finally {
      setIsSavingNote(false);
    }
  }

  async function downloadResume() {
    if (!data) return;
    const candidate = candidateOf(data.application);
    const resume = data.application.resume;
    const candidateId =
      typeof data.application.candidate === "string"
        ? data.application.candidate
        : candidate?._id;
    const resumeId = typeof resume === "string" ? resume : resume?._id;

    if (!candidateId || !resumeId) {
      setActionError("A linked candidate and resume are required to download this file.");
      return;
    }

    setIsDownloadingResume(true);
    setActionError("");
    setActionMessage("");
    try {
      const downloadUrl = await getResumeDownloadUrl(candidateId, resumeId);
      window.location.assign(downloadUrl);
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : "Unable to download this resume.",
      );
    } finally {
      setIsDownloadingResume(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <LoadingSpinner label="Loading application..." />
      </div>
    );
  }

  if (error || !data) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
        <Link
          className="text-sm font-semibold text-blue-700 hover:text-blue-900"
          href="/admin/applications"
        >
          ← Back to applications
        </Link>
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-5">
          <h1 className="font-semibold text-rose-950">Application unavailable</h1>
          <p className="mt-1 text-sm text-rose-800">
            {error ?? "Application data could not be loaded."}
          </p>
        </div>
      </main>
    );
  }

  const application = data.application;
  const candidate = candidateOf(application);
  const job = jobOf(application);
  const resume =
    typeof application.resume === "object" ? application.resume : undefined;
  const candidateName =
    candidate?.fullName ?? candidate?.name ?? "Candidate details unavailable";

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Link
        className="inline-flex items-center gap-2 text-sm font-semibold text-blue-700 hover:text-blue-900"
        href="/admin/applications"
      >
        <span aria-hidden="true">←</span> Applications
      </Link>

      <header className="mt-4 flex flex-col justify-between gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7 lg:flex-row lg:items-start">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
            Application record
          </p>
          <h1 className="mt-2 break-all text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            {application.applicationId}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Applied {formatDate(application.appliedAt)}
          </p>
          <div className="mt-4 flex flex-wrap items-center gap-2">
            <StatusBadge
              label={applicationStatusLabel[application.status]}
              tone={statusTone(application.status)}
            />
            {application.atsScore !== undefined && (
              <span className="rounded-full border border-slate-200 px-3 py-1 text-xs font-medium text-slate-600">
                ATS score: {application.atsScore}
              </span>
            )}
          </div>
        </div>
        <div className="w-full rounded-xl bg-slate-50 p-4 lg:max-w-md">
          <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
            Update status
          </p>
          <form className="mt-3 space-y-3" onSubmit={saveStatus}>
            <label className="block text-xs font-semibold text-slate-600">
              New status
              <select
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                onChange={(event) =>
                  setNextStatus(event.target.value as BackendApplicationStatus | "")
                }
                value={nextStatus}
              >
                <option value="">Select status</option>
                {statuses.map((status) => (
                  <option key={status} value={status}>
                    {applicationStatusLabel[status]}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Remarks (optional)
              <input
                className="mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                onChange={(event) => setStatusRemarks(event.target.value)}
                placeholder="Add a reason or update"
                value={statusRemarks}
              />
            </label>
            <button
              className="w-full rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!nextStatus || isSavingStatus}
              type="submit"
            >
              {isSavingStatus ? "Saving..." : "Save status"}
            </button>
          </form>
        </div>
      </header>

      {(actionError || actionMessage) && (
        <div
          aria-live="polite"
          className={`mt-4 rounded-lg border px-4 py-3 text-sm ${
            actionError
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
          role={actionError ? "alert" : "status"}
        >
          {actionError || actionMessage}
        </div>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-3">
        <div className="space-y-5 lg:col-span-2">
          <SectionCard title="Candidate information">
            <div className="mt-4 grid gap-x-8 gap-y-4 sm:grid-cols-2">
              <InfoField label="Candidate" value={candidateName} />
              <InfoField label="Email" value={candidate?.email} />
              <InfoField label="Phone" value={candidate?.mobileNumber} />
              <InfoField
                label="Location"
                value={candidate?.currentLocation ?? candidate?.location}
              />
              <InfoField
                label="Total experience"
                value={
                  candidate?.totalExperience === undefined
                    ? undefined
                    : `${candidate.totalExperience} years`
                }
              />
              <InfoField
                label="Relevant experience"
                value={
                  candidate?.relevantExperience === undefined
                    ? undefined
                    : `${candidate.relevantExperience} years`
                }
              />
              <InfoField
                label="Notice period"
                value={candidate?.currentNoticePeriod}
              />
              <InfoField label="Application ID" value={application.applicationId} />
            </div>
            {candidate?.primarySkills?.length ? (
              <div className="mt-5 border-t border-slate-100 pt-4">
                <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                  Candidate skills
                </p>
                <div className="mt-2 flex flex-wrap gap-2">
                  {candidate.primarySkills.map((skill) => (
                    <span
                      className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
                      key={skill}
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>
            ) : null}
          </SectionCard>

          <SectionCard title="Linked job">
            {job ? (
              <>
                <div className="mt-4 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                  <div>
                    <h3 className="text-lg font-semibold text-slate-900">
                      {job.jobTitle}
                    </h3>
                    <p className="mt-1 font-mono text-sm text-slate-500">
                      {job.jobId}
                    </p>
                  </div>
                  <Link
                    className="text-sm font-semibold text-blue-700 hover:text-blue-900"
                    href={`/admin/jobs/${job._id}`}
                  >
                    View job
                  </Link>
                </div>
                <div className="mt-4 grid gap-x-8 gap-y-4 border-t border-slate-100 pt-4 sm:grid-cols-2">
                  <InfoField label="Location" value={job.location} />
                  <InfoField label="Work mode" value={job.workMode} />
                  <InfoField label="Recruiter" value={recruiterName(application)} />
                  <InfoField
                    label="JD version"
                    value={
                      application.jdVersionNumber === undefined
                        ? undefined
                        : `v${application.jdVersionNumber}`
                    }
                  />
                </div>
              </>
            ) : (
              <p className="mt-3 text-sm text-slate-600">
                Linked job details are not available in this application response.
              </p>
            )}
          </SectionCard>

          <SectionCard title="Recruiter notes">
            <form className="mt-4" onSubmit={saveNote}>
              <label
                className="block text-xs font-semibold text-slate-600"
                htmlFor="application-note"
              >
                Add a private recruiter note
              </label>
              <textarea
                className="mt-1.5 min-h-24 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                id="application-note"
                onChange={(event) => setNoteText(event.target.value)}
                placeholder="Record relevant internal context for this application"
                value={noteText}
              />
              <div className="mt-2 flex justify-end">
                <button
                  className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={!noteText.trim() || isSavingNote}
                  type="submit"
                >
                  {isSavingNote ? "Saving..." : "Add note"}
                </button>
              </div>
            </form>
            <div className="mt-5 space-y-3 border-t border-slate-100 pt-4">
              {data.notes.length === 0 ? (
                <p className="text-sm text-slate-500">No recruiter notes recorded.</p>
              ) : (
                data.notes.map((note) => (
                  <article
                    className="rounded-lg border border-slate-200 bg-slate-50 p-4"
                    key={note._id}
                  >
                    <div className="flex flex-col justify-between gap-1 sm:flex-row">
                      <p className="text-xs font-semibold text-slate-700">
                        {typeof note.recruiter === "object" && note.recruiter
                          ? userName(note.recruiter)
                          : "Recruiter"}
                      </p>
                      <time className="text-xs text-slate-500">
                        {formatDate(note.createdAt)}
                      </time>
                    </div>
                    <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-700">
                      {note.note}
                    </p>
                  </article>
                ))
              )}
            </div>
          </SectionCard>
        </div>

        <aside className="space-y-5">
          <SectionCard title="Resume">
            {application.resume ? (
              <>
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
                  <p className="break-all font-medium text-slate-900">
                    {resume?.originalFileName ?? "Resume file"}
                  </p>
                  <p className="mt-1 text-sm text-slate-600">
                    Version{" "}
                    {resume?.version ?? application.resumeVersion ?? "Not provided"}
                  </p>
                  {resume && (
                    <p className="mt-1 text-xs text-slate-500">
                      {resume.mimeType} ·{" "}
                      {resume.fileSize.toLocaleString()} bytes · Uploaded{" "}
                      {formatDate(resume.uploadedAt)}
                    </p>
                  )}
                </div>
                <button
                  className="mt-3 w-full rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                  disabled={isDownloadingResume}
                  onClick={downloadResume}
                  type="button"
                >
                  {isDownloadingResume ? "Preparing download..." : "Download resume"}
                </button>
              </>
            ) : (
              <p className="mt-3 text-sm leading-6 text-slate-600">
                No resume is linked to this application record.
              </p>
            )}
          </SectionCard>

          <SectionCard title="Application summary">
            <dl className="mt-4 space-y-4">
              <SummaryItem label="Application ID" value={application.applicationId} />
              <SummaryItem label="Applied" value={formatDate(application.appliedAt)} />
              <SummaryItem
                label="Current status"
                value={applicationStatusLabel[application.status]}
              />
              <SummaryItem
                label="ATS score"
                value={displayValue(application.atsScore)}
              />
              <SummaryItem
                label="JD version"
                value={
                  application.jdVersionNumber === undefined
                    ? "Not provided"
                    : `v${application.jdVersionNumber}`
                }
              />
            </dl>
          </SectionCard>

          <SectionCard title="Status history">
            {data.history.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No status history recorded.
              </p>
            ) : (
              <ol className="mt-4 space-y-4">
                {data.history.map((item) => (
                  <li
                    className="border-l-2 border-blue-200 pl-4"
                    key={item._id}
                  >
                    <div className="flex flex-wrap items-center gap-2">
                      <StatusBadge
                        label={applicationStatusLabel[item.newStatus]}
                        tone={statusTone(item.newStatus)}
                      />
                      {item.previousStatus && (
                        <span className="text-xs text-slate-500">
                          from {applicationStatusLabel[item.previousStatus]}
                        </span>
                      )}
                    </div>
                    <p className="mt-1.5 text-xs text-slate-500">
                      {formatDate(item.changedAt ?? item.createdAt)} ·{" "}
                      {typeof item.changedBy === "object" && item.changedBy
                        ? userName(item.changedBy)
                        : "System user"}
                    </p>
                    {item.remarks && (
                      <p className="mt-2 text-sm leading-5 text-slate-700">
                        {item.remarks}
                      </p>
                    )}
                  </li>
                ))}
              </ol>
            )}
          </SectionCard>
        </aside>
      </div>
    </main>
  );
}

function InfoField({ label, value }: { label: string; value?: string }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-1 break-words text-sm font-medium text-slate-800">
        {displayValue(value)}
      </dd>
    </div>
  );
}

function SummaryItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex flex-col gap-1 border-b border-slate-100 pb-3 last:border-0 last:pb-0">
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="break-words text-sm font-medium text-slate-800">{value}</dd>
    </div>
  );
}
