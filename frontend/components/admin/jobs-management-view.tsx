"use client";

import Link from "next/link";
import { type FormEvent, useCallback, useMemo, useRef, useState } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAsyncData } from "@/hooks/use-async-data";
import { jobStatusLabel, workModeLabel } from "@/lib/admin-api-adapters";
import {
  createJob,
  deleteJob,
  getJobs,
  parseJobDescriptionText,
  updateJob,
} from "@/services/jobs.service";
import type {
  ApiJob,
  BackendEngagementType,
  BackendJobStatus,
  BackendWorkMode,
  CreateJobPayload,
} from "@/types/api";

type JobManagementData = { jobs: ApiJob[] };
type Feedback = { kind: "success" | "error"; message: string } | null;

// Per-job result while bulk-creating
type JobResult =
  | { status: "pending"; title: string }
  | { status: "parsing"; title: string }
  | { status: "creating"; title: string }
  | { status: "done"; title: string; jobId: string }
  | { status: "error"; title: string; error: string };

const emptyJobs: ApiJob[] = [];

const inputClassName =
  "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

const jobStatuses = Object.keys(jobStatusLabel) as BackendJobStatus[];

// ─── helpers ────────────────────────────────────────────────────────────────

/**
 * Split raw text into individual job description blocks.
 *
 * Auto-detects format (in priority order):
 *   1. Quote-delimited blocks — each job wrapped in "..." (WhatsApp / Telegram
 *      copy-paste style). Handles both "content" on one line and multi-line
 *      blocks where the opening/closing quote is on its own line.
 *   2. Explicit separator lines — ---, ===, ***, ___ on their own line.
 *   3. Three or more consecutive blank lines.
 */
function splitJdBlocks(raw: string): string[] {
  const text = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const lines = text.split("\n").map((l) => l.trimEnd());

  // ── Strategy 1: quote-delimited blocks ──────────────────────────────────
  const blocks: string[] = [];
  let current: string[] = [];
  let inBlock = false;

  for (const line of lines) {
    const trimmed = line.trim();
    const startsWithQuote =
      trimmed.startsWith('"') || trimmed.startsWith("\u201c");
    const isQuoteOnly =
      trimmed === '"' ||
      trimmed === "\u201c" ||
      trimmed === "\u201d" ||
      trimmed === "\u201e";

    if (!inBlock) {
      if (startsWithQuote) {
        inBlock = true;
        const afterQuote = trimmed.slice(1).trim();
        if (afterQuote.length > 0) {
          // Opening quote and content on the same line
          if (afterQuote.endsWith('"') || afterQuote.endsWith("\u201d")) {
            const content = afterQuote.slice(0, -1).trim();
            if (content.length > 20) blocks.push(content);
            inBlock = false;
          } else {
            current.push(afterQuote);
          }
        }
        // else: quote-only opening line — wait for content
      }
    } else {
      if (isQuoteOnly) {
        // Closing quote on its own line
        const block = current.join("\n").trim();
        if (block.length > 20) blocks.push(block);
        current = [];
        inBlock = false;
      } else if (startsWithQuote && current.length > 0) {
        // Next block's opening quote — close the current block, start the next
        const block = current.join("\n").trim();
        if (block.length > 20) blocks.push(block);
        current = [];
        const afterQuote = trimmed.slice(1).trim();
        if (afterQuote.length > 0) current.push(afterQuote);
        // inBlock stays true
      } else {
        current.push(line);
      }
    }
  }
  // Flush any remaining open block
  if (current.length > 0) {
    const block = current.join("\n").trim();
    if (block.length > 20) blocks.push(block);
  }

  if (blocks.length > 1) return blocks;

  // ── Strategy 2: explicit separator lines (---, ===, ***, ___) ───────────
  const dashBlocks = text
    .split(/^[-=*_]{3,}\s*$/m)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);
  if (dashBlocks.length > 1) return dashBlocks;

  // ── Strategy 3: three or more consecutive blank lines ───────────────────
  const blankBlocks = text
    .split(/\n{3,}/)
    .map((b) => b.trim())
    .filter((b) => b.length > 0);
  return blankBlocks.length > 0 ? blankBlocks : [];
}

function mapEmploymentType(raw: string | null): BackendEngagementType {
  if (!raw) return "other";
  const lower = raw.toLowerCase();
  if (lower.includes("contract_to_hire") || lower.includes("contract to hire"))
    return "contract_to_hire";
  if (lower.includes("contract")) return "contract";
  if (lower.includes("permanent") || lower.includes("full") || lower.includes("perm"))
    return "permanent";
  return "other";
}

function jobStatusTone(
  status: BackendJobStatus,
): "neutral" | "success" | "warning" | "hold" | "danger" | "info" {
  switch (status) {
    case "active":   return "success";
    case "draft":    return "neutral";
    case "on_hold":  return "hold";
    case "closed":   return "danger";
    case "archived": return "warning";
    default:         return "neutral";
  }
}

// ─── sub-components ─────────────────────────────────────────────────────────

function StatCard({ label, value, detail }: { label: string; value: number; detail: string }) {
  return (
    <article className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5">
      <p className="text-sm font-medium text-slate-500">{label}</p>
      <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{detail}</p>
    </article>
  );
}

function JobResultRow({ result }: { result: JobResult }) {
  const icons: Record<JobResult["status"], string> = {
    pending:  "○",
    parsing:  "◌",
    creating: "◌",
    done:     "✓",
    error:    "✕",
  };
  const tones: Record<JobResult["status"], string> = {
    pending:  "text-slate-400",
    parsing:  "text-blue-500",
    creating: "text-blue-500",
    done:     "text-emerald-600",
    error:    "text-rose-600",
  };

  return (
    <li className="flex items-start gap-2.5 py-1.5 text-sm">
      <span className={`mt-px font-mono text-base leading-none ${tones[result.status]}`}>
        {icons[result.status]}
      </span>
      <span className="flex-1">
        <span className="font-medium text-slate-800">{result.title}</span>
        {result.status === "parsing"  && <span className="ml-2 text-slate-400">Parsing…</span>}
        {result.status === "creating" && <span className="ml-2 text-slate-400">Creating…</span>}
        {result.status === "done"     && (
          <span className="ml-2 font-mono text-xs text-emerald-700">{result.jobId}</span>
        )}
        {result.status === "error"    && (
          <span className="ml-2 text-rose-600">{result.error}</span>
        )}
      </span>
    </li>
  );
}

// ─── main component ──────────────────────────────────────────────────────────

export function JobsManagementView() {
  const fetcher = useCallback(async (): Promise<JobManagementData> => {
    const jobs = await getJobs();
    return { jobs };
  }, []);
  const { data, isLoading, error, refetch } = useAsyncData(fetcher);
  const formRef = useRef<HTMLFormElement>(null);

  const [rawDescription, setRawDescription] = useState("");
  const [editing, setEditing]       = useState<ApiJob | null>(null);
  const [feedback, setFeedback]     = useState<Feedback>(null);
  const [busy, setBusy]             = useState(false);
  const [jobResults, setJobResults] = useState<JobResult[]>([]);
  const [search, setSearch]         = useState("");
  const [statusFilter, setStatusFilter] = useState<BackendJobStatus | "all">("all");
  const [publicationFilter, setPublicationFilter] = useState<"all" | "published" | "unpublished">("all");
  const [selectedJobs, setSelectedJobs] = useState<Set<string>>(new Set());

  const jobs        = data?.jobs ?? emptyJobs;
  const filteredJobs = useMemo(() => {
    const query = search.trim().toLowerCase();
    return jobs.filter((job) => {
      const clientName = typeof job.client === "string" ? "" : job.client.companyName;
      const matchesQuery =
        !query ||
        [job.jobId, job.jobTitle, clientName, job.location]
          .join(" ").toLowerCase().includes(query);
      const matchesStatus      = statusFilter === "all" || job.status === statusFilter;
      const matchesPublication =
        publicationFilter === "all" ||
        (publicationFilter === "published"   && job.isPublished) ||
        (publicationFilter === "unpublished" && !job.isPublished);
      return matchesQuery && matchesStatus && matchesPublication;
    });
  }, [jobs, publicationFilter, search, statusFilter]);

  const publishedCount = jobs.filter((j) => j.isPublished).length;
  const activeCount    = jobs.filter((j) => j.status === "active").length;
  const draftCount     = jobs.filter((j) => j.status === "draft").length;

  // How many blocks are in the current textarea
  const detectedBlocks = useMemo(() => {
    const blocks = splitJdBlocks(rawDescription);
    return blocks.length;
  }, [rawDescription]);

  function beginEdit(job: ApiJob) {
    setEditing(job);
    setRawDescription("");
    setJobResults([]);
    setFeedback(null);
    formRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function cancelEdit() {
    setEditing(null);
    setRawDescription("");
    setJobResults([]);
    setFeedback(null);
  }

  // ── single-job update (edit mode) ─────────────────────────────────────────
  async function saveEdit() {
    const trimmed = rawDescription.trim();
    if (!trimmed) {
      setFeedback({ kind: "error", message: "Paste a job description before submitting." });
      return;
    }
    setBusy(true);
    setFeedback(null);
    try {
      const parsed = await parseJobDescriptionText(trimmed);
      const payload: CreateJobPayload = {
        jobTitle:        parsed.jobTitle?.trim()           || "Untitled",
        location:        parsed.location?.trim()           || "TBD",
        workMode:        "hybrid" as BackendWorkMode,
        engagementType:  mapEmploymentType(parsed.employmentType),
        minExperience:   parsed.experienceMin              ?? 0,
        maxExperience:   Math.max(parsed.experienceMax ?? 0, parsed.experienceMin ?? 0),
        mandatorySkills: parsed.skills?.length ? parsed.skills : ["TBD"],
        publicJD:        parsed.description?.trim()        || undefined,
        responsibilities:parsed.responsibilities?.trim()   || undefined,
        education:       parsed.education?.trim()          || undefined,
        positions:       parsed.numberOfOpenings           ?? 1,
      };
      await updateJob(editing!._id, payload);
      setEditing(null);
      setRawDescription("");
      setFeedback({ kind: "success", message: "Job updated successfully." });
      await refetch();
    } catch (cause) {
      setFeedback({
        kind: "error",
        message: cause instanceof Error ? cause.message : "Unable to update the job.",
      });
    } finally {
      setBusy(false);
    }
  }

  // ── multi-job create ───────────────────────────────────────────────────────
  async function createMultiple() {
    const blocks = splitJdBlocks(rawDescription);
    if (blocks.length === 0) {
      setFeedback({ kind: "error", message: "Paste at least one job description before submitting." });
      return;
    }

    setFeedback(null);
    setBusy(true);

    // Initialise result rows — use a placeholder title until parsed
    const initial: JobResult[] = blocks.map((_, i) => ({
      status: "pending",
      title:  `Job ${i + 1}`,
    }));
    setJobResults(initial);

    let doneCount  = 0;
    let errorCount = 0;

    // Process each block sequentially to avoid hammering the API
    for (let i = 0; i < blocks.length; i++) {
      const block = blocks[i];

      // ── parse ──
      setJobResults((prev) =>
        prev.map((r, idx) => idx === i ? { ...r, status: "parsing" } : r)
      );

      let payload: CreateJobPayload;
      try {
        const parsed = await parseJobDescriptionText(block);
        const title  = parsed.jobTitle?.trim() || `Job ${i + 1}`;

        payload = {
          jobTitle:         title,
          location:         parsed.location?.trim()         || "TBD",
          workMode:         "hybrid" as BackendWorkMode,
          engagementType:   mapEmploymentType(parsed.employmentType),
          minExperience:    parsed.experienceMin             ?? 0,
          maxExperience:    Math.max(parsed.experienceMax ?? 0, parsed.experienceMin ?? 0),
          mandatorySkills:  parsed.skills?.length ? parsed.skills : ["TBD"],
          publicJD:         parsed.description?.trim()       || undefined,
          responsibilities: parsed.responsibilities?.trim()  || undefined,
          education:        parsed.education?.trim()         || undefined,
          positions:        parsed.numberOfOpenings          ?? 1,
        };

        setJobResults((prev) =>
          prev.map((r, idx) =>
            idx === i ? { status: "creating", title } : r
          )
        );
      } catch (cause) {
        const msg = cause instanceof Error ? cause.message : "Parse failed";
        setJobResults((prev) =>
          prev.map((r, idx) =>
            idx === i ? { status: "error", title: `Job ${i + 1}`, error: msg } : r
          )
        );
        errorCount++;
        continue;
      }

      // ── create ──
      try {
        const created = await createJob(payload);
        setJobResults((prev) =>
          prev.map((r, idx) =>
            idx === i ? { status: "done", title: payload.jobTitle, jobId: created.jobId } : r
          )
        );
        doneCount++;
      } catch (cause) {
        const msg = cause instanceof Error ? cause.message : "Create failed";
        setJobResults((prev) =>
          prev.map((r, idx) =>
            idx === i ? { status: "error", title: payload.jobTitle, error: msg } : r
          )
        );
        errorCount++;
      }
    }

    setBusy(false);
    setFeedback({
      kind: errorCount === 0 ? "success" : "error",
      message:
        errorCount === 0
          ? `${doneCount} job${doneCount !== 1 ? "s" : ""} created successfully.`
          : `${doneCount} created, ${errorCount} failed. See details below.`,
    });
    setRawDescription("");
    await refetch();
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (editing) {
      await saveEdit();
    } else {
      await createMultiple();
    }
  }

  async function remove(job: ApiJob) {
    if (!window.confirm(`Delete "${job.jobTitle}" (${job.jobId})?`)) return;
    setFeedback(null);
    setBusy(true);
    try {
      await deleteJob(job._id);
      setFeedback({ kind: "success", message: "Job deleted successfully." });
      // Optimistic update: remove from local state without full refetch
      await refetch();
    } catch (cause) {
      setFeedback({
        kind: "error",
        message: cause instanceof Error ? cause.message : "Unable to delete the job.",
      });
    } finally {
      setBusy(false);
    }
  }

  async function bulkDelete() {
    const jobsToDelete = Array.from(selectedJobs);
    if (jobsToDelete.length === 0) {
      setFeedback({ kind: "error", message: "No jobs selected." });
      return;
    }

    if (!window.confirm(`Delete ${jobsToDelete.length} selected job${jobsToDelete.length !== 1 ? "s" : ""}? This action cannot be undone.`)) {
      return;
    }

    setFeedback(null);
    setBusy(true);
    let successCount = 0;
    let errorCount = 0;

    for (const jobId of jobsToDelete) {
      try {
        await deleteJob(jobId);
        successCount++;
      } catch {
        errorCount++;
      }
    }

    setBusy(false);
    setSelectedJobs(new Set());
    setFeedback({
      kind: errorCount === 0 ? "success" : "error",
      message:
        errorCount === 0
          ? `${successCount} job${successCount !== 1 ? "s" : ""} deleted successfully.`
          : `${successCount} deleted, ${errorCount} failed.`,
    });
    await refetch();
  }

  async function togglePublish(job: ApiJob) {
    setFeedback(null);
    try {
      await updateJob(job._id, { isPublished: !job.isPublished });
      setFeedback({
        kind: "success",
        message: job.isPublished ? "Job unpublished." : "Job published.",
      });
      await refetch();
    } catch (cause) {
      setFeedback({
        kind: "error",
        message: cause instanceof Error ? cause.message : "Unable to update publication status.",
      });
    }
  }

  async function changeJobStatus(jobId: string, newStatus: BackendJobStatus) {
    setFeedback(null);
    try {
      await updateJob(jobId, { status: newStatus });
      setFeedback({
        kind: "success",
        message: `Job status changed to ${jobStatusLabel[newStatus]}.`,
      });
      await refetch();
    } catch (cause) {
      setFeedback({
        kind: "error",
        message: cause instanceof Error ? cause.message : "Unable to update job status.",
      });
    }
  }

  async function bulkPublish(publish: boolean) {
    const jobsToUpdate = Array.from(selectedJobs);
    if (jobsToUpdate.length === 0) {
      setFeedback({ kind: "error", message: "No jobs selected." });
      return;
    }

    const action = publish ? "publish" : "unpublish";
    if (!window.confirm(`${action.charAt(0).toUpperCase() + action.slice(1)} ${jobsToUpdate.length} selected job${jobsToUpdate.length !== 1 ? "s" : ""}?`)) {
      return;
    }

    setFeedback(null);
    setBusy(true);
    let successCount = 0;
    let errorCount = 0;

    for (const jobId of jobsToUpdate) {
      try {
        await updateJob(jobId, { isPublished: publish });
        successCount++;
      } catch {
        errorCount++;
      }
    }

    setBusy(false);
    setSelectedJobs(new Set());
    setFeedback({
      kind: errorCount === 0 ? "success" : "error",
      message:
        errorCount === 0
          ? `${successCount} job${successCount !== 1 ? "s" : ""} ${action}ed successfully.`
          : `${successCount} ${action}ed, ${errorCount} failed.`,
    });
    await refetch();
  }

  function toggleJobSelection(jobId: string) {
    setSelectedJobs((prev) => {
      const next = new Set(prev);
      if (next.has(jobId)) {
        next.delete(jobId);
      } else {
        next.add(jobId);
      }
      return next;
    });
  }

  function toggleSelectAll() {
    if (selectedJobs.size === filteredJobs.length) {
      setSelectedJobs(new Set());
    } else {
      setSelectedJobs(new Set(filteredJobs.map((j) => j._id)));
    }
  }

  // ─── render ───────────────────────────────────────────────────────────────

  const isMultiple = !editing && detectedBlocks > 1;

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
            Paste one or multiple job descriptions — the system parses and creates each job automatically.
          </p>
        </div>
        <a
          className="inline-flex min-h-11 items-center justify-center rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 focus:outline-none focus:ring-4 focus:ring-blue-200"
          href="#job-form"
          onClick={() => { if (editing) cancelEdit(); }}
        >
          Create job
        </a>
      </header>

      {feedback && (
        <p
          aria-live="polite"
          className={`mt-5 rounded-lg border px-4 py-3 text-sm ${
            feedback.kind === "error"
              ? "border-rose-200 bg-rose-50 text-rose-800"
              : "border-emerald-200 bg-emerald-50 text-emerald-800"
          }`}
        >
          {feedback.message}
        </p>
      )}

      {/* Stats */}
      {!isLoading && (
        <div className="mt-7 grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-4">
          <StatCard label="Total jobs"  value={jobs.length}    detail="all records" />
          <StatCard label="Active"      value={activeCount}    detail="actively hiring" />
          <StatCard label="Draft"       value={draftCount}     detail="not yet active" />
          <StatCard label="Published"   value={publishedCount} detail="visible to candidates" />
        </div>
      )}

      {/* Create / Edit form */}
      <section
        aria-labelledby="job-form-title"
        className="mt-7 scroll-mt-24 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7"
        id="job-form"
      >
        <div className="flex flex-col justify-between gap-2 border-b border-slate-100 pb-5 sm:flex-row sm:items-start">
          <div>
            <h2 className="text-xl font-semibold text-slate-950" id="job-form-title">
              {editing ? `Edit ${editing.jobId}` : "Create jobs"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {editing
                ? "Paste the updated job description and save."
                : "Paste one job description, or multiple separated by --- (three dashes) on its own line. Each block is parsed and created as a separate job."}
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

        <form
          className="mt-5 space-y-5"
          onSubmit={(event) => void save(event)}
          ref={formRef}
        >
          <div>
            <label className="block text-sm font-medium text-slate-700">
              Job description{isMultiple ? "s" : ""}
              <textarea
                className={`${inputClassName} min-h-56 resize-y`}
                disabled={busy}
                onChange={(event) => {
                  setRawDescription(event.target.value);
                  setJobResults([]);
                }}
                placeholder={
                  "Paste one job description here, or multiple — separate each with:\n\n---\n\nExample:\n\nJob Title: React Developer\nLocation: Bangalore\nExperience: 3-5 years\nSkills: React.js, TypeScript\n\n---\n\nJob Title: Node.js Engineer\nLocation: Remote\nExperience: 4-6 years\nSkills: Node.js, MongoDB"
                }
                value={rawDescription}
              />
            </label>

            {/* Live block detection indicator */}
            {rawDescription.trim() && !editing && (
              <div className="mt-2 flex items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-semibold ${
                    detectedBlocks > 1
                      ? "bg-blue-50 text-blue-700"
                      : "bg-slate-100 text-slate-600"
                  }`}
                >
                  {detectedBlocks > 1
                    ? `${detectedBlocks} job descriptions detected`
                    : "1 job description detected"}
                </span>
                {detectedBlocks > 1 && (
                  <span className="text-xs text-slate-400">
                    Separate with <code className="rounded bg-slate-100 px-1">---</code> to add more
                  </span>
                )}
              </div>
            )}
          </div>

          {/* Per-job progress list while creating */}
          {jobResults.length > 0 && (
            <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-3">
              <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-slate-500">
                Progress
              </p>
              <ul className="divide-y divide-slate-100">
                {jobResults.map((result, i) => (
                  <JobResultRow key={i} result={result} />
                ))}
              </ul>
            </div>
          )}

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
              disabled={busy || !rawDescription.trim()}
              type="submit"
            >
              {busy
                ? `Processing${jobResults.length > 0 ? ` ${jobResults.filter((r) => r.status === "done" || r.status === "error").length}/${jobResults.length}` : ""}…`
                : editing
                  ? "Save job changes"
                  : isMultiple
                    ? `Create ${detectedBlocks} jobs`
                    : "Create job"}
            </button>
          </div>
        </form>
      </section>

      {/* Jobs list */}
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
                {selectedJobs.size > 0 && (
                  <span className="ml-2 font-semibold text-blue-700">
                    · {selectedJobs.size} selected
                  </span>
                )}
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
                    setStatusFilter(event.target.value as BackendJobStatus | "all")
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
                      event.target.value as "all" | "published" | "unpublished",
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

          {/* Bulk actions */}
          {selectedJobs.size > 0 && (
            <div className="mt-4 flex flex-wrap items-center gap-3 rounded-lg border border-blue-200 bg-blue-50 px-4 py-3">
              <span className="text-sm font-semibold text-blue-900">
                {selectedJobs.size} job{selectedJobs.size !== 1 ? "s" : ""} selected
              </span>
              <div className="flex flex-wrap gap-2">
                <button
                  className="rounded-lg border border-emerald-300 bg-emerald-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                  disabled={busy}
                  onClick={() => void bulkPublish(true)}
                  type="button"
                >
                  Publish all
                </button>
                <button
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                  disabled={busy}
                  onClick={() => void bulkPublish(false)}
                  type="button"
                >
                  Unpublish all
                </button>
                <button
                  className="rounded-lg border border-rose-300 bg-rose-600 px-3 py-1.5 text-sm font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                  disabled={busy}
                  onClick={() => void bulkDelete()}
                  type="button"
                >
                  Delete all
                </button>
                <button
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-semibold text-slate-600 hover:bg-slate-50"
                  onClick={() => setSelectedJobs(new Set())}
                  type="button"
                >
                  Clear selection
                </button>
              </div>
            </div>
          )}
        </div>

        {isLoading ? (
          <div className="flex min-h-56 items-center justify-center">
            <LoadingSpinner label="Loading jobs..." />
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
                ? "Paste a job description above to create your first job."
                : "Try changing the search text or filters."}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full min-w-[980px] text-left text-sm">
              <thead className="bg-slate-50 text-xs font-semibold uppercase tracking-wide text-slate-500">
                <tr>
                  <th className="px-5 py-3.5">
                    <input
                      checked={filteredJobs.length > 0 && selectedJobs.size === filteredJobs.length}
                      className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-2 focus:ring-blue-100"
                      onChange={toggleSelectAll}
                      type="checkbox"
                      aria-label="Select all jobs"
                    />
                  </th>
                  <th className="px-4 py-3.5">Job / Job ID</th>
                  <th className="px-4 py-3.5">Client</th>
                  <th className="px-4 py-3.5">Location</th>
                  <th className="px-4 py-3.5">Positions</th>
                  <th className="px-4 py-3.5">Workflow</th>
                  <th className="px-4 py-3.5">Publication</th>
                  <th className="px-5 py-3.5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100">
                {filteredJobs.map((job) => (
                  <tr className="align-middle hover:bg-slate-50/70" key={job._id}>
                    <td className="px-5 py-4">
                      <input
                        checked={selectedJobs.has(job._id)}
                        className="h-4 w-4 rounded border-slate-300 text-blue-600 focus:ring-2 focus:ring-blue-100"
                        onChange={() => toggleJobSelection(job._id)}
                        type="checkbox"
                        aria-label={`Select ${job.jobTitle}`}
                      />
                    </td>
                    <td className="px-4 py-4">
                      <Link
                        className="font-semibold text-blue-700 hover:text-blue-900"
                        href={`/admin/jobs/${job._id}`}
                      >
                        {job.jobTitle}
                      </Link>
                      <p className="mt-1 font-mono text-xs text-slate-500">{job.jobId}</p>
                    </td>
                    <td className="px-4 py-4 text-slate-700">
                      {typeof job.client === "string" ? "—" : job.client.companyName}
                    </td>
                    <td className="px-4 py-4">
                      <p className="text-slate-800">{job.location}</p>
                      <p className="mt-1 text-xs text-slate-500">{workModeLabel(job.workMode)}</p>
                    </td>
                    <td className="px-4 py-4 text-slate-700">{job.positions}</td>
                    <td className="px-4 py-4">
                      <select
                        className="rounded-lg border border-slate-300 bg-white px-2.5 py-1.5 text-sm font-medium text-slate-700 outline-none transition hover:bg-slate-50 focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                        onChange={(e) => void changeJobStatus(job._id, e.target.value as BackendJobStatus)}
                        value={job.status}
                      >
                        {jobStatuses.map((status) => (
                          <option key={status} value={status}>
                            {jobStatusLabel[status]}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-4">
                      <button
                        className="group flex items-center gap-1.5"
                        onClick={() => void togglePublish(job)}
                        type="button"
                      >
                        <StatusBadge
                          label={job.isPublished ? "Published" : "Unpublished"}
                          tone={job.isPublished ? "success" : "neutral"}
                        />
                        <span className="text-xs text-slate-400 opacity-0 transition group-hover:opacity-100">
                          Click to {job.isPublished ? "unpublish" : "publish"}
                        </span>
                      </button>
                    </td>
                    <td className="px-5 py-4">
                      <div className="flex justify-end gap-3">
                        <button
                          className="text-sm font-semibold text-blue-700 hover:text-blue-900"
                          onClick={() => beginEdit(job)}
                          type="button"
                        >
                          Edit
                        </button>
                        <button
                          className="text-sm font-semibold text-rose-700 hover:text-rose-900"
                          onClick={() => void remove(job)}
                          type="button"
                        >
                          Delete
                        </button>
                      </div>
                    </td>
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
