"use client";

import Link from "next/link";
import { useCallback, useState } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useAsyncData } from "@/hooks/use-async-data";
import { candidateOf, jobOf } from "@/lib/admin-api-adapters";
import {
  getCandidateResumes,
  getResumeDownloadUrl,
} from "@/services/admin-management.service";
import { getApplicationById } from "@/services/applications.service";
import type { ApiApplication } from "@/types/api";
import type { ApiResume } from "@/types/api";

type ResumePreviewData = {
  resumes: ApiResume[];
  application: ApiApplication | null;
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

function formatFileSize(bytes: number): string {
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.ceil(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)} MB`;
}

export function ResumePreviewView({
  resumeId,
  candidateId,
  applicationId,
}: {
  resumeId: string;
  candidateId?: string;
  applicationId?: string;
}) {
  const [actionError, setActionError] = useState("");
  const [isPreparing, setIsPreparing] = useState(false);
  const [previewUrl, setPreviewUrl] = useState("");

  const fetcher = useCallback(async (): Promise<ResumePreviewData> => {
    if (!candidateId) {
      throw new Error(
        "Resume details require a candidate link. Open the resume from Resume Management.",
      );
    }

    const [resumes, application] = await Promise.all([
      getCandidateResumes(candidateId),
      applicationId ? getApplicationById(applicationId) : Promise.resolve(null),
    ]);

    if (
      application &&
      (typeof application.candidate === "string"
        ? application.candidate
        : application.candidate._id) !== candidateId
    ) {
      throw new Error("The selected application does not belong to this candidate.");
    }

    const linkedApplication =
      application &&
      ((typeof application.resume === "string"
        ? application.resume
        : application.resume?._id) === resumeId ||
        (application.submissionHistory ?? []).some(
          (submission) =>
            (typeof submission.resume === "string"
              ? submission.resume
              : submission.resume?._id) === resumeId,
        ))
        ? application
        : null;

    return { resumes, application: linkedApplication };
  }, [applicationId, candidateId, resumeId]);

  const { data, error, isLoading } = useAsyncData<ResumePreviewData>(
    fetcher,
    Boolean(candidateId),
  );
  const resume = data?.resumes.find((item) => (item._id ?? item.id) === resumeId);
  const candidate = data?.application
    ? candidateOf(data.application)
    : undefined;
  const job = data?.application ? jobOf(data.application) : undefined;

  async function prepareFile() {
    if (!candidateId || !resume) return;
    const id = resume._id ?? resume.id;
    if (!id) {
      setActionError("The resume ID is missing from the backend response.");
      return;
    }

    setIsPreparing(true);
    setActionError("");
    try {
      const url = await getResumeDownloadUrl(candidateId, id);
      if (resume.mimeType === "application/pdf") {
        setPreviewUrl(url);
      } else {
        window.location.assign(url);
      }
    } catch (cause) {
      setActionError(
        cause instanceof Error
          ? cause.message
          : "Unable to prepare a secure resume link.",
      );
    } finally {
      setIsPreparing(false);
    }
  }

  if (!candidateId) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <Link
          className="text-sm font-semibold text-blue-700 hover:text-blue-900"
          href="/admin/resumes"
        >
          ← Back to Resume Management
        </Link>
        <div className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-5">
          <h1 className="font-semibold text-amber-950">Candidate link required</h1>
          <p className="mt-1 text-sm leading-6 text-amber-900">
            Resume files are accessed through a candidate-scoped API. Select a
            resume from Resume Management to open its private details.
          </p>
        </div>
      </main>
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <LoadingSpinner label="Loading resume details..." />
      </div>
    );
  }

  if (error || !data) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <Link
          className="text-sm font-semibold text-blue-700 hover:text-blue-900"
          href="/admin/resumes"
        >
          ← Back to Resume Management
        </Link>
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-5" role="alert">
          <h1 className="font-semibold text-rose-950">Resume unavailable</h1>
          <p className="mt-1 text-sm text-rose-800">
            {error ?? "Resume details could not be loaded."}
          </p>
        </div>
      </main>
    );
  }

  if (!resume) {
    return (
      <main className="mx-auto max-w-3xl px-4 py-8 sm:px-6">
        <Link
          className="text-sm font-semibold text-blue-700 hover:text-blue-900"
          href="/admin/resumes"
        >
          ← Back to Resume Management
        </Link>
        <div className="mt-5 rounded-xl border border-slate-200 bg-white p-5">
          <h1 className="font-semibold text-slate-950">Resume version not found</h1>
          <p className="mt-1 text-sm text-slate-600">
            This resume is not available in the selected candidate&apos;s accessible records.
          </p>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Link
        className="text-sm font-semibold text-blue-700 hover:text-blue-900"
        href="/admin/resumes"
      >
        ← Back to Resume Management
      </Link>

      <header className="mt-4 flex flex-col justify-between gap-4 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-start sm:p-7">
        <div className="min-w-0">
          <p className="text-xs font-semibold uppercase tracking-[0.15em] text-blue-700">
            Private resume record
          </p>
          <h1 className="mt-2 break-all text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
            {resume.originalFileName}
          </h1>
          <p className="mt-2 text-sm text-slate-600">
            Version {resume.version} · Uploaded {formatDate(resume.uploadedAt)}
          </p>
        </div>
        <button
          className="shrink-0 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-wait disabled:opacity-60"
          disabled={isPreparing}
          onClick={() => void prepareFile()}
          type="button"
        >
          {isPreparing
            ? "Preparing..."
            : resume.mimeType === "application/pdf"
              ? "Preview PDF"
              : "Download resume"}
        </button>
      </header>

      {actionError && (
        <p
          className="mt-4 rounded-lg border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          role="alert"
        >
          {actionError}
        </p>
      )}

      <div className="mt-5 grid gap-5 lg:grid-cols-[minmax(0,1.5fr)_minmax(18rem,0.8fr)]">
        <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="text-base font-semibold text-slate-950">Resume preview</h2>
          {previewUrl && resume.mimeType === "application/pdf" ? (
            <div className="mt-4 overflow-hidden rounded-xl border border-slate-200">
              <iframe
                className="h-[75vh] min-h-[32rem] w-full bg-slate-100"
                src={previewUrl}
                title={`PDF preview of ${resume.originalFileName}`}
              />
              <div className="border-t border-slate-200 px-4 py-3 text-right">
                <a
                  className="text-sm font-semibold text-blue-700 hover:text-blue-900"
                  href={previewUrl}
                  rel="noreferrer"
                  target="_blank"
                >
                  Open PDF in a new tab
                </a>
              </div>
            </div>
          ) : (
            <div className="mt-4 flex min-h-64 flex-col items-center justify-center rounded-xl border border-dashed border-slate-300 bg-slate-50 p-6 text-center">
              <p className="font-semibold text-slate-900">
                {resume.mimeType === "application/pdf"
                  ? "Preview is not open"
                  : "Inline preview is unavailable for this file type"}
              </p>
              <p className="mt-2 max-w-md text-sm leading-6 text-slate-600">
                {resume.mimeType === "application/pdf"
                  ? "Use Preview PDF to load this private document."
                  : "Use Download resume to open the original DOC or DOCX file."}
              </p>
            </div>
          )}
        </section>

        <aside className="space-y-5">
          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-950">
              File information
            </h2>
            <dl className="mt-4 space-y-4">
              <DetailField label="File name" value={resume.originalFileName} />
              <DetailField label="File type" value={resume.mimeType} />
              <DetailField label="File size" value={formatFileSize(resume.fileSize)} />
              <DetailField label="Version" value={`v${resume.version}`} />
              <DetailField label="Uploaded" value={formatDate(resume.uploadedAt)} />
              <DetailField label="Candidate ObjectId" value={candidateId} />
            </dl>
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-950">
              Candidate and application
            </h2>
            {candidate || data.application ? (
              <dl className="mt-4 space-y-4">
                <DetailField
                  label="Candidate"
                  value={candidate?.fullName ?? candidate?.name}
                />
                <DetailField label="Email" value={candidate?.email} />
                <DetailField
                  label="Location"
                  value={candidate?.currentLocation ?? candidate?.location}
                />
                <DetailField
                  label="Application"
                  value={data.application?.applicationId}
                  href={
                    data.application
                      ? `/admin/applications/${data.application._id}`
                      : undefined
                  }
                />
                <DetailField label="Job" value={job?.jobTitle} />
                <DetailField label="Job ID" value={job?.jobId} />
              </dl>
            ) : (
              <p className="mt-3 text-sm leading-6 text-slate-600">
                Candidate profile details and application associations are not
                returned by the candidate-scoped resume API.
              </p>
            )}
          </section>

          <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
            <h2 className="text-base font-semibold text-slate-950">
              Version history
            </h2>
            <ol className="mt-3 divide-y divide-slate-100">
              {data.resumes.map((version) => {
                const id = version._id ?? version.id;
                const href = id
                  ? `/admin/resumes/${encodeURIComponent(id)}?candidateId=${encodeURIComponent(
                      candidateId,
                    )}${
                      applicationId
                        ? `&applicationId=${encodeURIComponent(applicationId)}`
                        : ""
                    }`
                  : undefined;
                const isSelected = id === resumeId;
                return (
                  <li
                    className="flex items-start justify-between gap-3 py-3 first:pt-0 last:pb-0"
                    key={id ?? version.version}
                  >
                    <div className="min-w-0">
                      {href && !isSelected ? (
                        <Link
                          className="font-semibold text-blue-700 hover:text-blue-900"
                          href={href}
                        >
                          Version {version.version}
                        </Link>
                      ) : (
                        <p className="font-semibold text-slate-900">
                          Version {version.version}
                          {isSelected ? " · Selected" : ""}
                        </p>
                      )}
                      <p className="mt-1 break-all text-xs text-slate-600">
                        {version.originalFileName}
                      </p>
                      <p className="mt-1 text-xs text-slate-500">
                        {formatDate(version.uploadedAt)}
                      </p>
                    </div>
                    <span className="shrink-0 text-xs text-slate-500">
                      {formatFileSize(version.fileSize)}
                    </span>
                  </li>
                );
              })}
            </ol>
          </section>
        </aside>
      </div>
    </main>
  );
}

function DetailField({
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
