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
  parseJobDescriptionFile,
  updateJob,
  type ParsedJobDescriptionFields,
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
 *      copy-paste style). Only applies when the text *starts* with a quote so
 *      a quoted phrase inside a normal JD is never mistaken for a wrapper.
 *   2. Explicit separator lines — ---, ===, ***, ___ on their own line.
 *   3. Otherwise the whole paste is a single job. Blank lines are section
 *      spacing inside one JD, never a job boundary: splitting on them
 *      shredded single JDs into one garbage job per section.
 */
const DATE_ONLY_BLOCK_RE =
  /^(?:\d{1,4}[\s./-]\d{1,2}[\s./-]\d{1,4}|[A-Za-z]{3,9}\s+\d{1,2},?\s+\d{4})$/;

const isMeaningfulJdBlock = (block: string): boolean => {
  const trimmed = block.trim();
  if (!trimmed) return false;
  if (DATE_ONLY_BLOCK_RE.test(trimmed)) return false;
  return /[a-z]/i.test(trimmed);
};

/**
 * Parse spreadsheet TSV or WhatsApp-style quoted blocks into individual JDs.
 * Handles Excel/Sheets multi-line cells wrapped in "..." with "" escapes
 * and trailing tab-separated columns (e.g. `"\t07-  12 - 2026`).
 */
function splitQuotedBlocks(text: string): string[] {
  const blocks: string[] = [];
  let i = 0;
  const len = text.length;

  const skipTrailingTsvColumns = () => {
    while (i < len && text[i] !== "\n") {
      i += 1;
    }
    if (i < len && text[i] === "\n") i += 1;
  };

  while (i < len) {
    // Skip blank lines and whitespace between blocks
    while (i < len && (text[i] === " " || text[i] === "\t" || text[i] === "\n")) {
      i += 1;
    }
    if (i >= len) break;

    const ch = text[i];
    if (ch === '"' || ch === "\u201c") {
      const isCurly = ch === "\u201c";
      const closeChar = isCurly ? "\u201d" : '"';
      i += 1;
      let current = "";

      while (i < len) {
        const cur = text[i];
        if (!isCurly && cur === '"' && text[i + 1] === '"') {
          current += '"';
          i += 2;
          continue;
        }
        if (cur === closeChar) {
          // Close the quoted cell when the quote ends the line/column/block
          const next = text[i + 1];
          if (
            next === undefined ||
            next === "\t" ||
            next === "\n" ||
            /^[ \t]*(?:\n|$)/.test(text.slice(i + 1, i + 20))
          ) {
            i += 1;
            skipTrailingTsvColumns();
            break;
          }
        }
        current += cur;
        i += 1;
      }

      const cleaned = current.trim();
      if (isMeaningfulJdBlock(cleaned)) {
        blocks.push(cleaned);
      }
      continue;
    }

    // Unquoted single-line row (strip trailing tab-separated columns)
    let lineEnd = text.indexOf("\n", i);
    if (lineEnd === -1) lineEnd = len;
    const rawLine = text.slice(i, lineEnd);
    const firstCol = rawLine.split("\t")[0]?.trim() ?? "";
    if (isMeaningfulJdBlock(firstCol)) {
      blocks.push(firstCol);
    }
    i = lineEnd + 1;
  }

  return blocks;
}

function splitJdBlocks(raw: string): string[] {
  const text = raw.replace(/\r\n/g, "\n").replace(/\r/g, "\n");
  const trimmedText = text.trim();
  if (!trimmedText) return [];
  const lines = text.split("\n").map((l) => l.trimEnd());

  // ── Strategy 1: quote-delimited blocks (Excel/Sheets TSV & WhatsApp) ───
  const firstLine = lines.find((l) => l.trim().length > 0)?.trim() ?? "";
  const startsWithQuote =
    firstLine.startsWith('"') || firstLine.startsWith("\u201c");

  if (startsWithQuote) {
    const blocks = splitQuotedBlocks(text);
    if (blocks.length > 0) return blocks;
  }

  // ── Strategy 2: explicit separator lines (---, ===, ***, ___) ───────────
  const dashBlocks = text
    .split(/^[-=*_]{3,}\s*$/m)
    .map((b) => b.trim())
    .filter((b) => isMeaningfulJdBlock(b));
  if (dashBlocks.length > 1) return dashBlocks;

  // ── Strategy 3: one job ──────────────────────────────────────────────────
  return [trimmedText];
}

function mapEmploymentType(
  raw: string | null,
  rawText?: string | null,
): BackendEngagementType {
  const fromValue = (value: string): BackendEngagementType | null => {
    const lower = value.toLowerCase();
    if (lower.includes("contract_to_hire") || lower.includes("contract to hire") || lower.includes("c2h"))
      return "contract_to_hire";
    if (/\bpart[\s-]*time\b/.test(lower)) return "other";
    if (lower.includes("freelance") || lower.includes("intern") || /\btemp\b/.test(lower))
      return "other";
    if (lower.includes("contract")) return "contract";
    if (
      lower.includes("permanent") ||
      lower.includes("full") ||
      lower.includes("perm") ||
      lower.includes("fte") ||
      lower.includes("regular") ||
      lower.includes("direct hire")
    )
      return "permanent";
    return null;
  };

  if (raw) {
    const mapped = fromValue(raw);
    if (mapped) return mapped;
  }

  // AI/paser left it empty: look for explicit wording in the raw JD
  // (label lines first, then the full text). Contract wording still wins
  // so "Engagement: Contract" jobs stay Contract.
  if (rawText) {
    const labeled = rawText.match(
      /^(?:engagement(?:\s+type)?|employment\s+type|job\s+type|type\s+of\s+engagement)\s*[:\-–—]\s*(.+)$/im
    );
    const fromLabel = labeled ? fromValue(labeled[1]) : null;
    if (fromLabel) return fromLabel;
    const fromText = fromValue(rawText);
    if (fromText) return fromText;
  }

  // No wording anywhere: these are permanent full-time roles by default,
  // not "Other".
  return "permanent";
}

/**
 * Reduce a title to ONLY the job title: first line, no greeting/label/
 * hiring prefixes, no trailing Exp/Location/Salary clauses or "| junk".
 */
function cleanJobTitleText(value: string | null | undefined): string {
  if (!value) return "";

  let title = (value.split("\n")[0] ?? "")
    .replace(/\*+/g, "")
    .replace(/^[\s#>*•\-–—"“”]+/, "")
    .replace(/["”]+$/, "")
    .trim();
  if (!title) return "";

  for (let i = 0; i < 3; i += 1) {
    const before = title;
    title = title
      .replace(
        /^(?:good\s+(?:morning|afternoon|evening|day)(?:\s+(?:team|all|everyone|folks))?|hello|hi|hey|greetings|dear\s+(?:team|hiring(?:\s+manager)?|sir|madam|all))\b\s*[,:\-–—]*\s*/i,
        ""
      )
      .replace(/^(?:job\s+title|title|position|role|designation|post|job\s+description|jd)\s*[:：\-–—]\s*/i, "")
      .replace(
        /^(?:we\s+are\s+|we're\s+)?(?:looking\s+for|hiring(?:\s+for)?|searching\s+for|need(?:ed|ing)?|opening\s+for|urgent(?:ly)?\s+(?:requirement|opening|hiring)(?:\s+for)?)\s+(?:a|an|the\s+)?(?:roles?\s+of\s+)?/i,
        ""
      )
      .trim();
    if (title === before) break;
  }

  if (!title) return "";

  // A metadata line is never a title: "Deployment Type: Onsite",
  // "Engagement: Contract", "Domain: FinTech", "Location: Pune", ...
  const metadataLabel = title.match(/^([A-Za-z][A-Za-z\s/&+-]{0,40}?)\s*[:：]\s*\S/);
  if (metadataLabel) {
    const label = metadataLabel[1].trim().toLowerCase().replace(/\s+/g, " ");
    const metadataLabels = new Set([
      "deployment type", "deployment", "work mode", "mode of work",
      "location type", "employment type", "job type", "work type",
      "engagement", "engagement type", "domain", "contract duration",
      "location", "work location", "exp", "experience", "salary", "ctc",
      "budget", "rate", "compensation", "pay", "skills", "skill", "skill set",
      "mandatory skills", "required skills", "preferred skills", "technical skills",
      "key skills", "good to have", "nice to have", "must have", "should have",
      "start date", "joining date", "rounds of interview", "interview rounds",
      "additional information", "department", "company", "company name", "client",
      "notice period", "shift", "shift timing", "shift timings", "timing", "timings",
      "time zone", "timezone", "duration", "openings", "type", "mode",
      "qualification", "qualifications", "education", "job code", "job id",
    ]);
    if (metadataLabels.has(label)) return "";
  }

  // Section and skill headings are never titles.
  if (
    /^(?:(?:mandatory|required|preferred|desired|key|core|primary|secondary|essential|additional|optional|technical|soft|must[\s-]+have|nice[\s-]+to[\s-]+have|good[\s-]+to[\s-]+have)\s+(?:skills?|qualifications?|requirements?|competencies|capabilities|criteria)|skills?\s+(?:required|preferred|set|matrix|summary)|skills?|skill\s*set|nice\s+to\s+have|good\s+to\s+have|must[\s-]+have|should\s+have|(?:key|core|main|primary|role|job)?\s*(?:responsibilities|requirements|qualifications?|duties|benefits|perks)|(?:job|role|position)\s+(?:description|summary|overview)|about(?:\s+(?:the\s+role|the\s+project|us|company))?|overview|summary|education|eligibility|additional\s+information|screening\s+criteria|candidate\s+submission\s+details)\s*(?:\([^)]*\))?\s*:?$/i.test(
      title
    )
  ) {
    return "";
  }

  if (
    /^(?:good\s+(?:morning|afternoon|evening|day)|hello|hi|hey|greetings|dear)\b/i.test(title)
  ) {
    return "";
  }

  title = title
    .replace(/,?\s*\byou\s+will\s+be\b.*$/i, "")
    .replace(/,?\s*\bwill\s+be\s+(based|responsible|working|located)\b.*$/i, "")
    .replace(/\s+(?:exp|experience|location|salary|ctc|budget|notice\s+period)\s*[:\-–—].*$/i, "")
    .replace(/\s*[-–—|•·]\s*(?:exp|experience|location|salary|ctc|budget|remote|hybrid|onsite|on-site|notice|skills?|shift|timings?|duration)\b.*$/i, "")
    .replace(/\s*[-–—|•·]\s*\d+\s*\+?\s*(?:years?|yrs?)\b.*$/i, "")
    .replace(/\s*[-–—|•·]\s*\d+[kl]?\s*(?:pm|lpm)\b.*$/i, "")
    .replace(/\s*\|\s*.*$/, "")
    .replace(/\+(?=[A-Za-z])/g, "+ ")
    .replace(/\s+/g, " ")
    .replace(/[\s\-–—,;:]+$/, "")
    .trim();

  if (!title || title.length < 3) return "";
  if (/^(job|title|position|role|opening|vacancy)$/i.test(title)) return "";
  if (title.split(/\s+/).length > 10) title = title.split(/\s+/).slice(0, 10).join(" ");
  return title.slice(0, 100).replace(/[\s\-–—,;:]+$/, "");
}

const UNNECESSARY_JD_LINE_RE =
  /^(?:deployment(?:\s+type)?|engagement|domain|mode\s+of\s+work|location\s+type|exp(?:erience)?|location|work\s+location|job\s+location|base\s+location|salary|ctc|budget|compensation|pay(?:\s+range)?|package|role|position|job\s+title|title|designation|department|company(?:\s+name)?|client|employment\s+type|job\s+type|work\s+mode|shift|timings?|duration|notice\s+period|skills?|skill\s+set|openings?|number\s+of\s+openings|job\s+code|job\s+id|job\s+reference|email|phone|contact|bond)\b\s*[:\-–—*]/i;

/**
 * Remove everything that is not job content from a JD body block:
 * greetings, sign-offs, separators, markdown emphasis and metadata
 * lines (their values already live in their own fields).
 */
function cleanDescriptionText(value: string | null | undefined): string | undefined {
  if (!value) return undefined;

  const rawLines = value
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  const kept: string[] = [];
  for (let i = 0; i < rawLines.length; i += 1) {
    const line = rawLines[i];
    if (/^[-=*_~]{3,}$/.test(line)) continue;
    if (/^(?:good\s+(?:morning|afternoon|evening|day)|hello\b|hi\s+(team|there|all|everyone)|dear\s+(hiring|team|sir|madam|all)|greetings\b|hey\s+(there|team|all))/i.test(line)) continue;
    if (UNNECESSARY_JD_LINE_RE.test(line)) continue;
    if (/^(?:thanks(?:\s+you)?|thank\s+you|regards|best\s+regards|warm\s+regards|cheers|sincerely)\b/i.test(line)) {
      const next = rawLines[i + 1];
      if (next && next.split(/\s+/).length <= 4 && !/[.!?]$/.test(next)) i += 1;
      continue;
    }
    kept.push(line);
  }

  const cleaned = kept
    .join("\n")
    .replace(/\*\*+/g, "")
    .replace(/__+/g, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return cleaned || undefined;
}

/**
 * Remove lines that are just the job title (bare or labelled) from a body
 * block — the title belongs in the backend jobTitle field only, wherever
 * it appeared in the JD (including at the very end).
 */
function removeTitleLines(
  value: string | undefined,
  title: string
): string | undefined {
  if (!value || !title) return value;
  const normalize = (text: string) =>
    text
      .toLowerCase()
      .replace(/^(?:job\s+title|title|position|role|designation|post)\s*[:\-–—]\s*/, "")
      .replace(/[^a-z0-9]+/g, " ")
      .trim();
  const titleKey = normalize(title);
  if (!titleKey) return value;
  const kept = value
    .split("\n")
    .filter((line) => normalize(line) !== titleKey)
    .join("\n")
    .trim();
  return kept || undefined;
}

function workModeFromText(value: string | null | undefined): BackendWorkMode | null {
  if (!value) return null;
  const lower = value.toLowerCase();
  const hasHybrid = /\bhybrid\b/.test(lower);
  const hasOnsite = /\b(on[\s-]*site|work\s+from\s+office|wfo)\b/.test(lower);
  // "(WFO/Hybrid)" means hybrid working, not a plain onsite job.
  if (hasHybrid && hasOnsite) return "hybrid";
  if (hasOnsite) return "onsite";
  if (hasHybrid) return "hybrid";
  if (/\bremote\b/.test(lower)) return "remote";
  return null;
}

function cleanLocationText(value: string | null | undefined): string | undefined {
  if (!value) return undefined;
  const result = value
    .trim()
    .replace(/^[\s#>*•\-–—"“”]+/, "")
    .split(/\s*\*\s*/)[0]
    .replace(/[.]+$/, "")
    .replace(/\s+/g, " ")
    .trim();
  return result || undefined;
}

/**
 * Deployment type for a parsed JD. Priority: the parser's workMode, an
 * explicit "Deployment Type:"/"Work Mode:" line in the raw JD, mode
 * keywords in location/employment type, then Onsite for any concrete
 * location (a city is an onsite job, never Hybrid by default).
 */
function mapWorkMode(
  parsed: ParsedJobDescriptionFields & { rawJdText?: string },
  rawText?: string | null,
  fallback?: BackendWorkMode,
): BackendWorkMode {
  // 1. Explicit deployment line in the raw JD ("Deployment Type: Onsite",
  //    "Work Mode: Remote", a standalone mode line) always wins.
  const raw = rawText ?? parsed.rawJdText;
  if (raw) {
    const labeled = raw.match(
      /^(?:deployment\s+type|work\s+mode|mode\s+of\s+work|working\s+mode|location\s+type|job\s+mode)\s*[:\-–—]\s*(.+)$/im
    );
    const fromRaw = workModeFromText(labeled?.[1]) ?? workModeFromText(raw.match(/^(remote|hybrid|onsite|on-site)$/im)?.[1]);
    if (fromRaw) return fromRaw;
  }

  // 2. Mode keywords in the parsed location / employment type.
  const fromFields =
    workModeFromText(parsed.location) ?? workModeFromText(parsed.employmentType);
  if (fromFields) return fromFields;

  // 3. AI said Remote -> trust it.
  if (parsed.workMode === "remote") return "remote";

  // 4. Concrete location (city) with no remote/hybrid wording = Onsite.
  //    This also corrects a guessed "hybrid" for city jobs.
  const location = parsed.location?.trim();
  if (location && !/^tbd$/i.test(location)) return "onsite";

  // 5. AI's onsite/hybrid, then the caller's fallback, then Onsite.
  if (
    parsed.workMode === "hybrid" ||
    parsed.workMode === "onsite"
  ) {
    return parsed.workMode;
  }
  return fallback ?? "onsite";
}

/**
 * Build the create/update payload from parsed JD fields. The public JD must
 * never be empty for a pasted/uploaded JD: fall back to the requirements
 * text, then to the raw source text, when the parser found no description
 * section.
 */
function toCreateJobPayload(
  parsed: ParsedJobDescriptionFields & { rawJdText?: string },
  rawFallback?: string,
  fallbackWorkMode?: BackendWorkMode,
): CreateJobPayload {
  // Sent to the backend using its own Create-Job field names only:
  // jobTitle, publicJD, minExperience, maxExperience, mandatorySkills,
  // responsibilities, education, location, workMode, engagementType,
  // positions. Parser-only fields (requirements, benefits, department,
  // salary...) have no backend Job field, so requirements text is folded
  // into publicJD instead of being sent under a name the backend rejects.
  const jobTitle = cleanJobTitleText(parsed.jobTitle) || "Untitled";
  const description = cleanDescriptionText(parsed.description);
  const requirements = cleanDescriptionText(parsed.requirements);
  const combinedDescription =
    (description && requirements && !description.includes(requirements)
      ? `${description}\n\n${requirements}`
      : description || requirements) ||
    cleanDescriptionText(parsed.rawJdText) ||
    cleanDescriptionText(rawFallback);
  // Title goes to jobTitle only — never repeated in publicJD, wherever
  // it appeared in the source JD (including as the last line).
  const publicJD = removeTitleLines(combinedDescription, jobTitle);

  return {
    jobTitle,
    location:        cleanLocationText(parsed.location) || "TBD",
    workMode:        mapWorkMode(parsed, rawFallback ?? parsed.rawJdText, fallbackWorkMode),
    engagementType:  mapEmploymentType(parsed.employmentType, rawFallback ?? parsed.rawJdText),
    minExperience:   parsed.experienceMin              ?? 0,
    // Keep null max as 0 so "2+ years" displays as 2+ Years, not "2 Years".
    maxExperience:   parsed.experienceMax              ?? 0,
    mandatorySkills: parsed.skills?.length ? parsed.skills : ["TBD"],
    publicJD,
    responsibilities:removeTitleLines(cleanDescriptionText(parsed.responsibilities), jobTitle),
    education:       parsed.education?.trim()          || undefined,
    positions:       parsed.numberOfOpenings           ?? 1,
  };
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

// ─── parsed JD display component ────────────────────────────────────────────
// Shows only the essentials, cleaned: job title, location, experience,
// skills and description. No codes, departments, salary, company or other
// metadata clutter.
function ParsedJDDisplay({ parsed }: { parsed: ParsedJobDescriptionFields | null }) {
  if (!parsed) return null;

  const title = cleanJobTitleText(parsed.jobTitle);
  const workMode = mapWorkMode(parsed);
  const description = removeTitleLines(
    cleanDescriptionText(parsed.description) ||
      cleanDescriptionText(parsed.requirements),
    title
  );

  return (
    <div className="rounded-2xl border border-emerald-200 bg-emerald-50 p-5 shadow-sm">
      <div className="flex items-center gap-2 mb-4">
        <svg
          className="h-5 w-5 text-emerald-600"
          fill="none"
          viewBox="0 0 24 24"
          stroke="currentColor"
        >
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeWidth={2}
            d="M9 12l2 2 4-4m6 2a9 9 0 11-18 0 9 9 0 0118 0z"
          />
        </svg>
        <h3 className="text-lg font-semibold text-emerald-900">
          AI-Parsed Job Details
        </h3>
      </div>

      {title && (
        <p className="mb-4 text-xl font-semibold text-slate-950">{title}</p>
      )}

      <div className="grid gap-4 sm:grid-cols-2">
        {parsed.location && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Location
            </h4>
            <p className="mt-2 text-sm font-medium text-slate-900">
              {parsed.location.trim()}
            </p>
          </div>
        )}
        <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Deployment Type
          </h4>
          <p className="mt-2 text-sm font-medium text-slate-900">
            {workModeLabel(workMode)}
          </p>
        </div>
        {parsed.experienceMin !== null && (
          <div className="rounded-lg border border-slate-200 bg-slate-50 p-4">
            <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Experience
            </h4>
            <p className="mt-2 text-sm font-medium text-slate-900">
              {parsed.experienceMin} - {parsed.experienceMax ?? "∞"} Years
            </p>
          </div>
        )}
      </div>

      {parsed.skills?.length > 0 && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Skills
          </h4>
          <div className="mt-2 flex flex-wrap gap-2">
            {parsed.skills.map((item, idx) => (
              <span
                key={idx}
                className="rounded-full bg-white px-3 py-1 text-xs font-medium text-slate-700 border border-slate-200"
              >
                {item}
              </span>
            ))}
          </div>
        </div>
      )}

      {description && (
        <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 p-4">
          <h4 className="text-xs font-semibold uppercase tracking-wider text-slate-500">
            Description
          </h4>
          <p className="mt-2 text-sm font-medium text-slate-900 whitespace-pre-wrap">
            {description}
          </p>
        </div>
      )}
    </div>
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
  const uploadSeqRef = useRef(0);

  const [rawDescription, setRawDescription] = useState("");
  const [parsedJD, setParsedJD] = useState<ParsedJobDescriptionFields | null>(null);
  const [uploadedFile, setUploadedFile] = useState<File | null>(null);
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
      const payload = toCreateJobPayload(parsed, trimmed, editing?.workMode);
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
    // If file uploaded, use parsed JD directly
    if (uploadedFile && parsedJD) {
      setFeedback(null);
      setBusy(true);
      
      const payload = toCreateJobPayload(parsedJD);
      const title = payload.jobTitle;
      
      try {
        await createJob(payload);
        setFeedback({
          kind: "success",
          message: `Job "${title}" created successfully from uploaded file.`,
        });
        await refetch();
        // Reset form
        setUploadedFile(null);
        setParsedJD(null);
        setRawDescription("");
      } catch (cause) {
        setFeedback({
          kind: "error",
          message: cause instanceof Error ? cause.message : "Unable to create job.",
        });
      } finally {
        setBusy(false);
      }
      return;
    }

    // Otherwise, process pasted text blocks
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
    const failedBlocks: string[] = [];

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

        payload = toCreateJobPayload(parsed, block);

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
        failedBlocks.push(block);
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
        failedBlocks.push(block);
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
    // Keep failed blocks in the textarea so they can be retried instead of
    // being silently discarded.
    setRawDescription(failedBlocks.join("\n\n---\n\n"));
    await refetch();
  }

  async function handleFileUpload(event: React.ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    const seq = ++uploadSeqRef.current;
    setUploadedFile(file);
    setParsedJD(null);
    setRawDescription("");
    setJobResults([]);
    setFeedback(null);
    setBusy(true);

    try {
      const parsed = await parseJobDescriptionFile(file);
      if (uploadSeqRef.current !== seq) return;
      setParsedJD(parsed);
    } catch (error) {
      if (uploadSeqRef.current !== seq) return;
      setParsedJD(null);
      setUploadedFile(null);
      setFeedback({
        kind: "error",
        message: error instanceof Error ? error.message : "Failed to parse job description",
      });
    } finally {
      if (uploadSeqRef.current === seq) setBusy(false);
    }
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
          {/* File Upload Section */}
          <div className="rounded-2xl border border-slate-200 bg-slate-50 p-5">
            <h3 className="text-sm font-semibold text-slate-900">
              Upload Job Description File
            </h3>
            <p className="mt-1 text-xs text-slate-500">
              Upload a PDF or Word document. AI will parse and format it automatically.
            </p>
            
            <div className="mt-3">
              <input
                type="file"
                accept=".pdf,.doc,.docx"
                disabled={busy || !!editing}
                onChange={handleFileUpload}
                className="block w-full text-sm text-slate-600 file:mr-4 file:py-2 file:px-4 file:rounded-full file:border-0 file:text-sm file:font-semibold file:bg-blue-50 file:text-blue-700 hover:file:bg-blue-100 disabled:opacity-50 disabled:cursor-not-allowed"
              />
              {uploadedFile && !editing && (
                <div className="mt-3 flex items-center justify-between rounded-lg bg-white p-3 text-sm border border-slate-200">
                  <div className="flex items-center gap-2">
                    <svg
                      className="h-5 w-5 text-blue-600"
                      fill="none"
                      viewBox="0 0 24 24"
                      stroke="currentColor"
                    >
                      <path
                        strokeLinecap="round"
                        strokeLinejoin="round"
                        strokeWidth={2}
                        d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                      />
                    </svg>
                    <span className="font-medium text-slate-700">{uploadedFile.name}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      uploadSeqRef.current++;
                      setBusy(false);
                      setUploadedFile(null);
                      setParsedJD(null);
                      setRawDescription("");
                    }}
                    className="text-xs text-rose-600 hover:text-rose-800"
                  >
                    Remove
                  </button>
                </div>
              )}
            </div>

            {/* AI Parsing Status */}
            {uploadedFile && !parsedJD && !editing && (
              <div className="mt-3 flex items-center gap-2 text-xs text-blue-600">
                <svg className="h-4 w-4 animate-spin" fill="none" viewBox="0 0 24 24">
                  <circle
                    className="opacity-25"
                    cx="12"
                    cy="12"
                    r="10"
                    stroke="currentColor"
                    strokeWidth="4"
                  ></circle>
                  <path
                    className="opacity-75"
                    fill="currentColor"
                    d="M4 12a8 8 0 018-8V0C5.373 0 0 5.373 0 12h4zm2 5.291A7.962 7.962 0 014 12H0c0 3.042 1.135 5.824 3 7.938l3-2.647z"
                  ></path>
                </svg>
                <span>AI parsing in progress...</span>
              </div>
            )}
          </div>

          {/* Parsed JD Display - Show when file uploaded */}
          {parsedJD && !editing && (
            <ParsedJDDisplay parsed={parsedJD} />
          )}

          {/* Paste Text Section - Show when no file or editing */}
          {(!uploadedFile || editing) && (
            <div>
              <label className="block text-sm font-medium text-slate-700">
                {editing ? "Update job description" : "Or paste job description text"}
                <textarea
                  className={`${inputClassName} min-h-56 resize-y`}
                  disabled={busy || (parsedJD !== null)}
                  onChange={(event) => {
                    setRawDescription(event.target.value);
                    setParsedJD(null);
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
          )}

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
              disabled={
                busy || 
                (!rawDescription.trim() && !parsedJD)
              }
              type="submit"
            >
              {busy
                ? `Processing${jobResults.length > 0 ? ` ${jobResults.filter((r) => r.status === "done" || r.status === "error").length}/${jobResults.length}` : ""}…`
                : editing
                  ? "Save job changes"
                  : parsedJD
                    ? "Publish Job"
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
