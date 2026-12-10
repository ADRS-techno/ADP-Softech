"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { useCallback, useState } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAsyncData } from "@/hooks/use-async-data";
import {
  formatExperience,
  jobClientName,
  jobStatusLabel,
  userName,
  workModeLabel,
} from "@/lib/admin-api-adapters";
import {
  getJobById,
  updateJobPublication,
  updateJobStatus,
} from "@/services/jobs.service";
import type { ApiJob, BackendJobStatus } from "@/types/api";

type Feedback = { kind: "success" | "error"; message: string } | null;

function statusTone(
  status: BackendJobStatus,
): "neutral" | "success" | "warning" | "hold" | "danger" | "info" {
  switch (status) {
    case "active":
      return "success";
    case "draft":
      return "neutral";
    case "on_hold":
      return "hold";
    case "closed":
      return "danger";
    case "archived":
      return "warning";
  }
}

function displayDate(value?: string): string {
  if (!value) return "Not set";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? "Not set"
    : date.toLocaleDateString(undefined, {
        year: "numeric",
        month: "short",
        day: "numeric",
      });
}

function InfoItem({ label, value }: { label: string; value: string }) {
  return (
    <div className="min-w-0">
      <dt className="text-xs font-semibold uppercase tracking-wide text-slate-500">
        {label}
      </dt>
      <dd className="mt-1.5 break-words text-sm font-medium text-slate-900">
        {value || "Not provided"}
      </dd>
    </div>
  );
}

function ContentCard({
  title,
  children,
}: {
  title: string;
  children: ReactNode;
}) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
      <h2 className="text-lg font-semibold text-slate-950">{title}</h2>
      {children}
    </section>
  );
}

function JobDetails({ job }: { job: ApiJob }) {
  const details = [
    ["Client", jobClientName(job)],
    ["Location", job.location],
    ["Work mode", workModeLabel(job.workMode)],
    ["Engagement type", job.engagementType.replaceAll("_", " ")],
    ["Experience", formatExperience(job.minExperience, job.maxExperience)],
    ["Number of positions", String(job.positions)],
    ["Application deadline", displayDate(job.deadline)],
    ["Recruiter owner", userName(job.recruiterOwner)],
    ["Work timings", job.workTimings || "Not provided"],
    ["Time zone", job.timeZone || "Not provided"],
    ["Budget / rate", job.budget || "Not provided"],
    ["Budget shown publicly", job.showBudgetPublicly ? "Yes" : "No"],
  ] as const;

  return (
    <>
      <ContentCard title="Job Information">
        <dl className="mt-5 grid gap-x-6 gap-y-5 sm:grid-cols-2 xl:grid-cols-3">
          {details.map(([label, value]) => (
            <InfoItem key={label} label={label} value={value} />
          ))}
        </dl>
      </ContentCard>

      <ContentCard title="Description">
        <div className="mt-4 space-y-5">
          <div>
            <h3 className="text-sm font-semibold text-slate-700">
              Public job description
            </h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
              {job.publicJD || "No public description provided."}
            </p>
          </div>
          <div className="border-t border-slate-100 pt-4">
            <h3 className="text-sm font-semibold text-slate-700">
              Responsibilities
            </h3>
            <p className="mt-2 whitespace-pre-wrap text-sm leading-6 text-slate-600">
              {job.responsibilities || "No responsibilities provided."}
            </p>
          </div>
          {job.originalJDFile && (
            <div className="border-t border-slate-100 pt-4">
              <h3 className="text-sm font-semibold text-slate-700">
                Confidential source JD
              </h3>
              <p className="mt-2 text-sm text-slate-600">
                An original JD file is attached. Private file access is not
                exposed as a control on this page.
              </p>
            </div>
          )}
        </div>
      </ContentCard>

      <ContentCard title="Requirements">
        <div className="mt-5 grid gap-6 lg:grid-cols-2">
          <div>
            <h3 className="text-sm font-semibold text-slate-700">
              Mandatory skills
            </h3>
            {job.mandatorySkills.length > 0 ? (
              <ul className="mt-3 flex flex-wrap gap-2">
                {job.mandatorySkills.map((skill) => (
                  <li
                    className="rounded-full bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-800"
                    key={skill}
                  >
                    {skill}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500">None provided.</p>
            )}
          </div>
          <div>
            <h3 className="text-sm font-semibold text-slate-700">
              Preferred skills
            </h3>
            {job.preferredSkills.length > 0 ? (
              <ul className="mt-3 flex flex-wrap gap-2">
                {job.preferredSkills.map((skill) => (
                  <li
                    className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-700"
                    key={skill}
                  >
                    {skill}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="mt-2 text-sm text-slate-500">None provided.</p>
            )}
          </div>
          <InfoItem label="Education" value={job.education || "Not provided"} />
          <InfoItem label="Eligibility" value={job.eligibility || "Not provided"} />
        </div>
      </ContentCard>
    </>
  );
}

export function JobDetailView({ jobId }: { jobId: string }) {
  const fetcher = useCallback(() => getJobById(jobId), [jobId]);
  const { data: job, isLoading, error, refetch, setData } = useAsyncData(fetcher);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [saving, setSaving] = useState(false);

  async function applyStatus(
    status: BackendJobStatus,
    isPublished?: boolean,
  ) {
    if (!job) return;
    if (
      status === "archived" &&
      !window.confirm(`Archive ${job.jobId} — ${job.jobTitle}?`)
    ) {
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      let updated = await updateJobStatus(job._id, status);
      if (isPublished !== undefined) {
        updated = await updateJobPublication(updated._id, isPublished);
      }
      setData(updated);
      setFeedback({ kind: "success", message: "Job workflow updated." });
    } catch (cause) {
      setFeedback({
        kind: "error",
        message:
          cause instanceof Error
            ? cause.message
            : "Unable to update the job workflow.",
      });
    } finally {
      setSaving(false);
    }
  }

  if (isLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center">
        <LoadingSpinner label="Loading job details..." />
      </div>
    );
  }

  if (!job) {
    return (
      <main className="mx-auto max-w-5xl px-5 py-8">
        <Link
          className="text-sm font-semibold text-blue-700 hover:text-blue-900"
          href="/admin/jobs"
        >
          Back to jobs
        </Link>
        <div
          className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-5"
          role="alert"
        >
          <p className="text-sm text-rose-800">
            {error ?? "Job not found."}
          </p>
          <button
            className="mt-3 rounded-lg border border-rose-300 bg-white px-3 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-100"
            onClick={() => void refetch()}
            type="button"
          >
            Retry
          </button>
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <Link
        className="text-sm font-semibold text-blue-700 hover:text-blue-900"
        href="/admin/jobs"
      >
        ← Back to jobs
      </Link>

      <section className="mt-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <div className="flex flex-col justify-between gap-5 lg:flex-row lg:items-start">
          <div className="min-w-0">
            <p className="font-mono text-xs font-semibold tracking-wide text-blue-700">
              {job.jobId}
            </p>
            <h1 className="mt-2 text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              {job.jobTitle}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {jobClientName(job)} <span aria-hidden="true">·</span>{" "}
              {job.location} <span aria-hidden="true">·</span>{" "}
              {workModeLabel(job.workMode)}
            </p>
            <div className="mt-4 flex flex-wrap gap-2">
              <StatusBadge
                label={jobStatusLabel[job.status]}
                tone={statusTone(job.status)}
              />
              <StatusBadge
                label={job.isPublished ? "Published" : "Unpublished"}
                tone={job.isPublished ? "success" : "neutral"}
              />
            </div>
          </div>

          <div className="flex flex-wrap gap-2">
            <button
              className="rounded-lg bg-blue-700 px-3.5 py-2.5 text-sm font-semibold text-white hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={saving}
              onClick={() => void applyStatus("active", true)}
              type="button"
            >
              Publish
            </button>
            <button
              className="rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={saving}
              onClick={() => void applyStatus("on_hold", false)}
              type="button"
            >
              Put on hold
            </button>
            <button
              className="rounded-lg border border-slate-300 px-3.5 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={saving}
              onClick={() => void applyStatus("closed", false)}
              type="button"
            >
              Close
            </button>
            {job.status !== "archived" && (
              <button
                className="rounded-lg border border-amber-300 px-3.5 py-2.5 text-sm font-semibold text-amber-800 hover:bg-amber-50 disabled:cursor-not-allowed disabled:opacity-60"
                disabled={saving}
                onClick={() => void applyStatus("archived", false)}
                type="button"
              >
                Archive
              </button>
            )}
          </div>
        </div>

        {feedback && (
          <p
            aria-live="polite"
            className={`mt-5 rounded-lg border px-4 py-3 text-sm ${
              feedback.kind === "error"
                ? "border-rose-200 bg-rose-50 text-rose-800"
                : "border-emerald-200 bg-emerald-50 text-emerald-800"
            }`}
            role={feedback.kind === "error" ? "alert" : "status"}
          >
            {feedback.message}
          </p>
        )}
      </section>

      <div className="mt-6 grid gap-5">
        <JobDetails job={job} />
      </div>
    </main>
  );
}
