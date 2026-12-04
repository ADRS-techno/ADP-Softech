"use client";

import Link from "next/link";
import { type FormEvent, useCallback, useMemo, useRef, useState } from "react";
import type { ReactNode } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAsyncData } from "@/hooks/use-async-data";
import { useAuth } from "@/hooks/use-auth";
import { jobStatusLabel, workModeLabel } from "@/lib/admin-api-adapters";
import { createJob, deleteJob, getJobs, updateJob } from "@/services/jobs.service";
import { getClients } from "@/services/clients.service";
import type {
  ApiClient,
  ApiJob,
  BackendEngagementType,
  BackendJobStatus,
  BackendWorkMode,
  CreateJobPayload,
} from "@/types/api";

type JobFormState = {
  jobTitle: string;
  client: string;
  location: string;
  workMode: BackendWorkMode;
  engagementType: BackendEngagementType;
  minExperience: string;
  maxExperience: string;
  mandatorySkills: string;
  preferredSkills: string;
  publicJD: string;
  responsibilities: string;
  education: string;
  workTimings: string;
  timeZone: string;
  eligibility: string;
  positions: string;
  deadline: string;
  budget: string;
  showBudgetPublicly: boolean;
};

type JobManagementData = { jobs: ApiJob[]; clients: ApiClient[] };
type Feedback = { kind: "success" | "error"; message: string } | null;

const blankForm: JobFormState = {
  jobTitle: "",
  client: "",
  location: "",
  workMode: "hybrid",
  engagementType: "permanent",
  minExperience: "0",
  maxExperience: "0",
  mandatorySkills: "",
  preferredSkills: "",
  publicJD: "",
  responsibilities: "",
  education: "",
  workTimings: "",
  timeZone: "",
  eligibility: "",
  positions: "1",
  deadline: "",
  budget: "",
  showBudgetPublicly: false,
};

const emptyJobs: ApiJob[] = [];
const emptyClients: ApiClient[] = [];

const inputClassName =
  "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

const jobStatuses = Object.keys(jobStatusLabel) as BackendJobStatus[];

function dateInputValue(value?: string): string {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "" : date.toISOString().slice(0, 10);
}

function getJobForm(job: ApiJob): JobFormState {
  return {
    jobTitle: job.jobTitle,
    client: typeof job.client === "string" ? job.client : job.client._id,
    location: job.location,
    workMode: job.workMode,
    engagementType: job.engagementType,
    minExperience: String(job.minExperience),
    maxExperience: String(job.maxExperience),
    mandatorySkills: job.mandatorySkills.join(", "),
    preferredSkills: job.preferredSkills.join(", "),
    publicJD: job.publicJD ?? "",
    responsibilities: job.responsibilities ?? "",
    education: job.education ?? "",
    workTimings: job.workTimings ?? "",
    timeZone: job.timeZone ?? "",
    eligibility: job.eligibility ?? "",
    positions: String(job.positions),
    deadline: dateInputValue(job.deadline),
    budget: job.budget ?? "",
    showBudgetPublicly: job.showBudgetPublicly,
  };
}

function parseSkills(value: string): string[] {
  return value
    .split(",")
    .map((skill) => skill.trim())
    .filter(Boolean);
}

function jobStatusTone(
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
    default:
      return "neutral";
  }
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

function FormSection({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  return (
    <section className="border-t border-slate-100 pt-5 first:border-0 first:pt-0">
      <div>
        <h3 className="text-base font-semibold text-slate-900">{title}</h3>
        <p className="mt-1 text-sm text-slate-500">{description}</p>
      </div>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

export function JobsManagementView() {
  const { user, hasPermission } = useAuth("admin");
  const isSuperAdmin = user?.role === "super_admin";
  const canCreateJob = hasPermission("jobs.create");
  const canEditJob = hasPermission("jobs.edit");
  const canDeleteJob = hasPermission("jobs.delete");
  const fetcher = useCallback(async (): Promise<JobManagementData> => {
    const [jobs, clients] = await Promise.all([
      getJobs(),
      isSuperAdmin ? getClients().catch(() => []) : Promise.resolve([]),
    ]);
    return { jobs, clients };
  }, [isSuperAdmin]);
  const { data, isLoading, error, refetch } = useAsyncData(fetcher);
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState<JobFormState>(blankForm);
  const [editing, setEditing] = useState<ApiJob | null>(null);
  const [feedback, setFeedback] = useState<Feedback>(null);
  const [busy, setBusy] = useState(false);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState<BackendJobStatus | "all">(
    "all",
  );
  const [publicationFilter, setPublicationFilter] = useState<
    "all" | "published" | "unpublished"
  >("all");

  const jobs = data?.jobs ?? emptyJobs;
  const clients = data?.clients ?? emptyClients;
  const filteredJobs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return jobs.filter((job) => {
      const clientName =
        typeof job.client === "string" ? "" : job.client.companyName;
      const matchesQuery =
        !query ||
        [job.jobId, job.jobTitle, clientName, job.location]
          .join(" ")
          .toLowerCase()
          .includes(query);
      const matchesStatus =
        statusFilter === "all" || job.status === statusFilter;
      const matchesPublication =
        publicationFilter === "all" ||
        (publicationFilter === "published" && job.isPublished) ||
        (publicationFilter === "unpublished" && !job.isPublished);
      return matchesQuery && matchesStatus && matchesPublication;
    });
  }, [jobs, publicationFilter, search, statusFilter]);

  const publishedCount = jobs.filter((job) => job.isPublished).length;
  const activeCount = jobs.filter((job) => job.status === "active").length;
  const draftCount = jobs.filter((job) => job.status === "draft").length;

  function updateForm<Key extends keyof JobFormState>(
    key: Key,
    value: JobFormState[Key],
  ) {
    setForm((current) => ({ ...current, [key]: value }));
  }

  function beginEdit(job: ApiJob) {
    setEditing(job);
    setForm(getJobForm(job));
    setFeedback(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function cancelEdit() {
    setEditing(null);
    setForm(blankForm);
    setFeedback(null);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setFeedback(null);

    const minExperience = Number(form.minExperience);
    const maxExperience = Number(form.maxExperience);
    const positions = Number(form.positions);
    const mandatorySkills = parseSkills(form.mandatorySkills);

    if (maxExperience < minExperience) {
      setFeedback({
        kind: "error",
        message: "Maximum experience must be at least the minimum experience.",
      });
      return;
    }

    if (mandatorySkills.length === 0) {
      setFeedback({
        kind: "error",
        message: "Add at least one mandatory skill, separated by commas.",
      });
      return;
    }

    const payload: CreateJobPayload = {
      jobTitle: form.jobTitle.trim(),
      client: form.client,
      location: form.location.trim(),
      workMode: form.workMode,
      engagementType: form.engagementType,
      minExperience,
      maxExperience,
      mandatorySkills,
      preferredSkills: parseSkills(form.preferredSkills),
      publicJD: form.publicJD.trim() || undefined,
      responsibilities: form.responsibilities.trim() || undefined,
      education: form.education.trim() || undefined,
      workTimings: form.workTimings.trim() || undefined,
      timeZone: form.timeZone.trim() || undefined,
      eligibility: form.eligibility.trim() || undefined,
      positions,
      deadline: form.deadline || undefined,
      budget: form.budget.trim() || undefined,
      showBudgetPublicly: form.showBudgetPublicly,
    };

    setBusy(true);
    try {
      if (editing) {
        await updateJob(editing._id, payload);
      } else {
        await createJob(payload);
      }
      setEditing(null);
      setForm(blankForm);
      setFeedback({
        kind: "success",
        message: editing ? "Job updated successfully." : "Job created successfully.",
      });
      await refetch();
    } catch (cause) {
      setFeedback({
        kind: "error",
        message:
          cause instanceof Error ? cause.message : "Unable to save the job.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function remove(job: ApiJob) {
    if (!window.confirm(`Delete "${job.jobTitle}" (${job.jobId})?`)) return;
    setFeedback(null);
    try {
      await deleteJob(job._id);
      setFeedback({ kind: "success", message: "Job deleted successfully." });
      await refetch();
    } catch (cause) {
      setFeedback({
        kind: "error",
        message:
          cause instanceof Error ? cause.message : "Unable to delete the job.",
      });
    }
  }

  const clientUnavailable = clients.length === 0 && !isLoading;

  return (
    <main className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-8 lg:px-8">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.16em] text-blue-700">
            Recruitment operations
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
            Jobs Management
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            Create and manage job records, review publication status, and keep
            hiring requirements organized.
          </p>
        </div>
        {canCreateJob && (
          <a
            className="inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 focus:outline-none focus:ring-4 focus:ring-blue-200"
            href="#job-form"
            onClick={() => {
              if (editing) cancelEdit();
            }}
          >
            Create job
          </a>
        )}
      </header>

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

      <section
        aria-label="Job statistics"
        className="mt-6 grid gap-3 sm:grid-cols-2 xl:grid-cols-4"
      >
        <StatCard label="Total jobs" value={jobs.length} detail="All accessible job records" />
        <StatCard label="Active" value={activeCount} detail="Jobs with active workflow status" />
        <StatCard label="Drafts" value={draftCount} detail="Jobs not yet active" />
        <StatCard label="Published" value={publishedCount} detail="Visible publication state" />
      </section>

      {(canCreateJob || (Boolean(editing) && canEditJob)) && (
        <section
          aria-labelledby="job-form-title"
          className="mt-7 scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
          id="job-form"
        >
        <div className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-5 sm:flex-row sm:items-start">
          <div>
            <h2 className="text-xl font-semibold text-slate-950" id="job-form-title">
              {editing ? `Edit ${editing.jobId}` : "Create a job"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              Enter job details supported by the recruitment API. Status and
              publication are managed from the job detail page.
            </p>
          </div>
          {editing && (
            <button
              className="self-start rounded-lg border border-slate-300 px-3 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
              onClick={cancelEdit}
              type="button"
            >
              Cancel editing
            </button>
          )}
        </div>

        {clientUnavailable && (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 px-4 py-3 text-sm text-amber-900">
            Client options could not be loaded. Retry the page before creating
            or editing a job.
          </p>
        )}

        <form
          className="mt-5 space-y-6"
          onSubmit={(event) => void save(event)}
          ref={formRef}
        >
          <FormSection
            description="Identify the client role and working arrangement."
            title="Job Information"
          >
            <label className="block text-sm font-medium text-slate-700">
              Job title <span className="text-rose-600">*</span>
              <input
                className={inputClassName}
                minLength={2}
                onChange={(event) => updateForm("jobTitle", event.target.value)}
                placeholder="e.g. Senior Software Engineer"
                required
                value={form.jobTitle}
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Client <span className="text-rose-600">*</span>
              <select
                className={inputClassName}
                disabled={clientUnavailable}
                onChange={(event) => updateForm("client", event.target.value)}
                required
                value={form.client}
              >
                <option value="">Select a client</option>
                {clients.map((client) => (
                  <option key={client._id} value={client._id}>
                    {client.companyName}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Location <span className="text-rose-600">*</span>
              <input
                className={inputClassName}
                onChange={(event) => updateForm("location", event.target.value)}
                placeholder="City, region, or country"
                required
                value={form.location}
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Work mode <span className="text-rose-600">*</span>
              <select
                className={inputClassName}
                onChange={(event) =>
                  updateForm("workMode", event.target.value as BackendWorkMode)
                }
                value={form.workMode}
              >
                <option value="remote">Remote</option>
                <option value="hybrid">Hybrid</option>
                <option value="onsite">On-site</option>
              </select>
            </label>
            <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
              Engagement type <span className="text-rose-600">*</span>
              <select
                className={inputClassName}
                onChange={(event) =>
                  updateForm(
                    "engagementType",
                    event.target.value as BackendEngagementType,
                  )
                }
                value={form.engagementType}
              >
                <option value="permanent">Permanent</option>
                <option value="contract">Contract</option>
                <option value="contract_to_hire">Contract-to-hire</option>
                <option value="other">Other</option>
              </select>
            </label>
          </FormSection>

          <FormSection
            description="Add the candidate-facing description and role responsibilities."
            title="Description"
          >
            <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
              Public job description
              <textarea
                className={`${inputClassName} min-h-28 resize-y`}
                onChange={(event) => updateForm("publicJD", event.target.value)}
                placeholder="Candidate-facing job summary"
                value={form.publicJD}
              />
            </label>
            <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
              Responsibilities
              <textarea
                className={`${inputClassName} min-h-28 resize-y`}
                onChange={(event) =>
                  updateForm("responsibilities", event.target.value)
                }
                placeholder="Key responsibilities and expected outcomes"
                value={form.responsibilities}
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Work timings
              <input
                className={inputClassName}
                onChange={(event) =>
                  updateForm("workTimings", event.target.value)
                }
                placeholder="Working hours or shift"
                value={form.workTimings}
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Time zone
              <input
                className={inputClassName}
                onChange={(event) => updateForm("timeZone", event.target.value)}
                placeholder="e.g. Asia/Kolkata"
                value={form.timeZone}
              />
            </label>
          </FormSection>

          <FormSection
            description="Specify experience and qualification criteria used for this role."
            title="Requirements"
          >
            <label className="block text-sm font-medium text-slate-700">
              Minimum experience (years) <span className="text-rose-600">*</span>
              <input
                className={inputClassName}
                min={0}
                onChange={(event) =>
                  updateForm("minExperience", event.target.value)
                }
                required
                type="number"
                value={form.minExperience}
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Maximum experience (years) <span className="text-rose-600">*</span>
              <input
                className={inputClassName}
                min={Number(form.minExperience) || 0}
                onChange={(event) =>
                  updateForm("maxExperience", event.target.value)
                }
                required
                type="number"
                value={form.maxExperience}
              />
            </label>
            <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
              Mandatory skills <span className="text-rose-600">*</span>
              <textarea
                className={`${inputClassName} min-h-24 resize-y`}
                onChange={(event) =>
                  updateForm("mandatorySkills", event.target.value)
                }
                placeholder="Separate skills with commas"
                required
                value={form.mandatorySkills}
              />
              <span className="mt-1 block text-xs font-normal text-slate-500">
                Enter at least one skill. Separate multiple skills with commas.
              </span>
            </label>
            <label className="block text-sm font-medium text-slate-700 sm:col-span-2">
              Preferred skills
              <textarea
                className={`${inputClassName} min-h-20 resize-y`}
                onChange={(event) =>
                  updateForm("preferredSkills", event.target.value)
                }
                placeholder="Optional skills, separated by commas"
                value={form.preferredSkills}
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Education
              <input
                className={inputClassName}
                onChange={(event) => updateForm("education", event.target.value)}
                placeholder="Education requirements"
                value={form.education}
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Eligibility
              <input
                className={inputClassName}
                onChange={(event) =>
                  updateForm("eligibility", event.target.value)
                }
                placeholder="Additional role eligibility criteria"
                value={form.eligibility}
              />
            </label>
          </FormSection>

          <FormSection
            description="Set hiring capacity, deadline, and internal budget visibility."
            title="Job Management"
          >
            <label className="block text-sm font-medium text-slate-700">
              Number of positions <span className="text-rose-600">*</span>
              <input
                className={inputClassName}
                min={1}
                onChange={(event) => updateForm("positions", event.target.value)}
                required
                type="number"
                value={form.positions}
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Application deadline
              <input
                className={inputClassName}
                onChange={(event) => updateForm("deadline", event.target.value)}
                type="date"
                value={form.deadline}
              />
            </label>
            <label className="block text-sm font-medium text-slate-700">
              Budget / rate
              <input
                className={inputClassName}
                onChange={(event) => updateForm("budget", event.target.value)}
                placeholder="Internal budget or rate"
                value={form.budget}
              />
            </label>
            <label className="flex items-start gap-3 rounded-lg border border-slate-200 bg-slate-50 p-3 text-sm text-slate-700">
              <input
                checked={form.showBudgetPublicly}
                className="mt-0.5 size-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                onChange={(event) =>
                  updateForm("showBudgetPublicly", event.target.checked)
                }
                type="checkbox"
              />
              <span>
                <span className="block font-medium text-slate-800">
                  Show budget publicly
                </span>
                <span className="mt-0.5 block text-xs text-slate-500">
                  Off by default. Only enable when the approved job listing may
                  disclose the budget.
                </span>
              </span>
            </label>
          </FormSection>

          <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
            {editing && (
              <button
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                onClick={cancelEdit}
                type="button"
              >
                Cancel
              </button>
            )}
            <button
              className="rounded-lg bg-blue-700 px-5 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-60"
              disabled={busy || clientUnavailable}
              type="submit"
            >
              {busy
                ? "Saving job..."
                : editing
                  ? "Save job changes"
                  : "Create job"}
            </button>
          </div>
        </form>
      </section>
      )}

      <section
        aria-labelledby="jobs-list-title"
        className="mt-7 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="border-b border-slate-200 p-5 sm:p-6">
          <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-end">
            <div>
              <h2 className="text-xl font-semibold text-slate-950" id="jobs-list-title">
                Job records
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                {filteredJobs.length} of {jobs.length} jobs shown
              </p>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              <label className="text-xs font-semibold text-slate-600">
                Search jobs
                <input
                  aria-label="Search jobs"
                  className={`${inputClassName} min-w-56`}
                  onChange={(event) => setSearch(event.target.value)}
                  placeholder="Job ID, title, client, location"
                  type="search"
                  value={search}
                />
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Workflow status
                <select
                  className={inputClassName}
                  onChange={(event) =>
                    setStatusFilter(
                      event.target.value as BackendJobStatus | "all",
                    )
                  }
                  value={statusFilter}
                >
                  <option value="all">All statuses</option>
                  {jobStatuses.map((status) => (
                    <option key={status} value={status}>
                      {jobStatusLabel[status]}
                    </option>
                  ))}
                </select>
              </label>
              <label className="text-xs font-semibold text-slate-600">
                Publication
                <select
                  className={inputClassName}
                  onChange={(event) =>
                    setPublicationFilter(
                      event.target.value as
                        | "all"
                        | "published"
                        | "unpublished",
                    )
                  }
                  value={publicationFilter}
                >
                  <option value="all">All publication states</option>
                  <option value="published">Published</option>
                  <option value="unpublished">Unpublished</option>
                </select>
              </label>
            </div>
          </div>
        </div>

        {isLoading ? (
          <div className="flex min-h-56 items-center justify-center">
            <LoadingSpinner label="Loading jobs and clients..." />
          </div>
        ) : error ? (
          <div className="p-6" role="alert">
            <p className="text-sm text-rose-700">Unable to load jobs: {error}</p>
            <button
              className="mt-3 rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
              onClick={() => void refetch()}
              type="button"
            >
              Retry
            </button>
          </div>
        ) : filteredJobs.length === 0 ? (
          <div className="px-5 py-14 text-center">
            <h3 className="font-semibold text-slate-900">
              {jobs.length === 0 ? "No jobs yet" : "No matching jobs"}
            </h3>
            <p className="mt-1 text-sm text-slate-500">
              {jobs.length === 0
                ? "Create a job to begin managing your hiring requirements."
                : "Try changing the search text or filters."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">Job / Job ID</th>
                  <th className="px-4 py-3.5">Client</th>
                  <th className="px-4 py-3.5">Location</th>
                  <th className="px-4 py-3.5">Positions</th>
                  <th className="px-4 py-3.5">Workflow</th>
                  <th className="px-4 py-3.5">Publication</th>
                  {(canEditJob || canDeleteJob) && (
                    <th className="px-5 py-3.5 text-right">Actions</th>
                  )}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredJobs.map((job) => (
                  <tr className="align-middle hover:bg-slate-50/70" key={job._id}>
                    <td className="px-5 py-4">
                      <Link
                        className="font-semibold text-blue-700 hover:text-blue-900"
                        href={`/admin/jobs/${job._id}`}
                      >
                        {job.jobTitle}
                      </Link>
                      <p className="mt-1 font-mono text-xs text-slate-500">
                        {job.jobId}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-slate-700">
                      {typeof job.client === "string"
                        ? "Client details unavailable"
                        : job.client.companyName}
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-slate-800">{job.location}</p>
                      <p className="mt-1 text-xs text-slate-500">
                        {workModeLabel(job.workMode)}
                      </p>
                    </td>
                    <td className="px-4 py-4 text-slate-700">{job.positions}</td>
                    <td className="px-4 py-4">
                      <StatusBadge
                        label={jobStatusLabel[job.status]}
                        tone={jobStatusTone(job.status)}
                      />
                    </td>
                    <td className="px-4 py-4">
                      <StatusBadge
                        label={job.isPublished ? "Published" : "Unpublished"}
                        tone={job.isPublished ? "success" : "neutral"}
                      />
                    </td>
                    {(canEditJob || canDeleteJob) && (
                      <td className="px-5 py-4">
                        <div className="flex justify-end gap-3">
                          {canEditJob && (
                            <button
                              className="text-sm font-semibold text-blue-700 hover:text-blue-900"
                              onClick={() => beginEdit(job)}
                              type="button"
                            >
                              Edit
                            </button>
                          )}
                          {canDeleteJob && (
                            <button
                              className="text-sm font-semibold text-rose-700 hover:text-rose-900"
                              onClick={() => void remove(job)}
                              type="button"
                            >
                              Delete
                            </button>
                          )}
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </main>
  );
}
