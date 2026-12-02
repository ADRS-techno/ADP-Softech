"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { Pagination } from "@/components/ui/pagination";
import { SearchBar } from "@/components/ui/search-bar";
import { StatusBadge } from "@/components/ui/status-badge";
import {
  candidateManagementRecords,
  type CandidateManagementRecord,
} from "@/constants/admin-content";
import { downloadXlsx } from "@/lib/xlsx-export";

const pageSize = 5;

const statusTones: Record<
  string,
  "neutral" | "success" | "warning" | "hold" | "danger" | "info"
> = {
  available: "success",
  shortlisted: "info",
  "interview scheduled": "info",
  "technical screening": "info",
  "resume under review": "warning",
  "in review": "warning",
  "on hold": "hold",
  rejected: "danger",
};

const selectClassName =
  "mt-1.5 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 outline-none transition focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

function getStatusTone(status: string) {
  return statusTones[status.toLowerCase()] ?? "neutral";
}

function escapeCsv(value: string) {
  const safeValue = /^[\t\r\n ]*[=+\-@]/.test(value) ? `'${value}` : value;
  return `"${safeValue.replaceAll('"', '""')}"`;
}

function initials(name: string) {
  return name
    .split(" ")
    .filter(Boolean)
    .slice(0, 2)
    .map((part) => part[0])
    .join("")
    .toUpperCase();
}

function CandidateIdentity({
  candidate,
}: {
  candidate: CandidateManagementRecord;
}) {
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-blue-50 text-xs font-bold text-blue-800 ring-1 ring-blue-100">
        {initials(candidate.title)}
      </span>
      <span className="min-w-0">
        <span className="block truncate font-semibold text-slate-900">
          {candidate.title}
        </span>
        <span className="mt-0.5 block truncate text-xs text-slate-500">
          {candidate.detail}
        </span>
      </span>
    </div>
  );
}

export function CandidateManagementView() {
  const [query, setQuery] = useState("");
  const [skillsFilter, setSkillsFilter] = useState("");
  const [experienceFilter, setExperienceFilter] = useState("");
  const [locationFilter, setLocationFilter] = useState("");
  const [statusFilter, setStatusFilter] = useState("");
  const [appliedDateFrom, setAppliedDateFrom] = useState("");
  const [duplicatesOnly, setDuplicatesOnly] = useState(false);
  const [currentPage, setCurrentPage] = useState(1);
  const [exportMessage, setExportMessage] = useState("");

  const skillOptions = useMemo(
    () =>
      [
        ...new Set(
          candidateManagementRecords.flatMap(
            (candidate) => candidate.primarySkills,
          ),
        ),
      ].sort(),
    [],
  );
  const locationOptions = useMemo(
    () =>
      [...new Set(candidateManagementRecords.map((candidate) => candidate.location))].sort(),
    [],
  );
  const statusOptions = useMemo(
    () =>
      [...new Set(candidateManagementRecords.map((candidate) => candidate.status))].sort(),
    [],
  );

  const filteredCandidates = useMemo(() => {
    const searchTerm = query.trim().toLowerCase();
    return candidateManagementRecords.filter((candidate) => {
      const matchesSearch =
        !searchTerm ||
        [
          candidate.id,
          candidate.title,
          candidate.detail,
          candidate.phoneNumber,
          candidate.location,
          ...candidate.primarySkills,
        ].some((value) => value.toLowerCase().includes(searchTerm));
      const matchesSkill =
        !skillsFilter || candidate.primarySkills.includes(skillsFilter);
      const matchesLocation =
        !locationFilter || candidate.location === locationFilter;
      const matchesStatus = !statusFilter || candidate.status === statusFilter;
      const matchesDate =
        !appliedDateFrom || candidate.lastAppliedDate >= appliedDateFrom;
      const matchesDuplicate =
        !duplicatesOnly || Boolean(candidate.duplicateWarning);
      const matchesExperience =
        !experienceFilter ||
        (experienceFilter === "0-3" && candidate.experienceYears <= 3) ||
        (experienceFilter === "3-5" &&
          candidate.experienceYears > 3 &&
          candidate.experienceYears <= 5) ||
        (experienceFilter === "5-8" &&
          candidate.experienceYears > 5 &&
          candidate.experienceYears <= 8) ||
        (experienceFilter === "8+" && candidate.experienceYears > 8);
      return (
        matchesSearch &&
        matchesSkill &&
        matchesLocation &&
        matchesStatus &&
        matchesDate &&
        matchesDuplicate &&
        matchesExperience
      );
    });
  }, [
    appliedDateFrom,
    duplicatesOnly,
    experienceFilter,
    locationFilter,
    query,
    skillsFilter,
    statusFilter,
  ]);

  const totalPages = Math.ceil(filteredCandidates.length / pageSize);
  const visibleCandidates = filteredCandidates.slice(
    (currentPage - 1) * pageSize,
    currentPage * pageSize,
  );
  const totalCandidates = candidateManagementRecords.length;
  const inReviewCount = candidateManagementRecords.filter((candidate) =>
    ["resume under review", "in review", "technical screening"].includes(
      candidate.status.toLowerCase(),
    ),
  ).length;
  const interviewCount = candidateManagementRecords.filter(
    (candidate) => candidate.status.toLowerCase() === "interview scheduled",
  ).length;
  const duplicateCount = candidateManagementRecords.filter(
    (candidate) => Boolean(candidate.duplicateWarning),
  ).length;
  const hasFilters = Boolean(
    query ||
      skillsFilter ||
      experienceFilter ||
      locationFilter ||
      statusFilter ||
      appliedDateFrom ||
      duplicatesOnly,
  );

  function exportCandidates(format: "csv" | "xlsx") {
    const headings = [
      "Candidate ID",
      "Full Name",
      "Email",
      "Phone",
      "Primary Skills",
      "Experience",
      "Location",
      "Notice Period",
      "Current Status",
      "Total Applications",
    ];
    const rows = filteredCandidates.map((candidate) => [
      candidate.id,
      candidate.title,
      candidate.detail,
      candidate.phoneNumber,
      candidate.primarySkills.join("; "),
      `${candidate.experienceYears} years`,
      candidate.location,
      candidate.noticePeriod,
      candidate.status,
      String(candidate.totalApplications),
    ]);

    if (format === "csv") {
      const csv = [headings, ...rows]
        .map((row) => row.map(escapeCsv).join(","))
        .join("\r\n");
      const url = URL.createObjectURL(
        new Blob([csv], { type: "text/csv;charset=utf-8" }),
      );
      const anchor = document.createElement("a");
      anchor.href = url;
      anchor.download = "adp-softech-candidates.csv";
      anchor.click();
      URL.revokeObjectURL(url);
    } else {
      downloadXlsx("adp-softech-candidates.xlsx", "Candidates", headings, rows);
    }
    setExportMessage(
      `${filteredCandidates.length} candidate records exported as ${format.toUpperCase()}.`,
    );
  }

  function clearFilters() {
    setQuery("");
    setSkillsFilter("");
    setExperienceFilter("");
    setLocationFilter("");
    setStatusFilter("");
    setAppliedDateFrom("");
    setDuplicatesOnly(false);
    setCurrentPage(1);
    setExportMessage("");
  }

  function updateFilter(update: () => void) {
    update();
    setCurrentPage(1);
  }

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 xl:px-8">
      <header className="flex flex-col gap-5 lg:flex-row lg:items-end lg:justify-between">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">
            Recruitment CRM <span className="mx-1 text-slate-300">/</span>{" "}
            Talent pool
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
            Candidate management
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            Search, qualify, and review candidate profiles across your
            recruitment pipeline.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-2 sm:flex">
          <button
            className="rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm font-semibold text-slate-700 shadow-sm transition hover:bg-slate-50 sm:px-4"
            onClick={() => exportCandidates("csv")}
            type="button"
          >
            Export CSV
          </button>
          <button
            className="rounded-lg bg-blue-700 px-3 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 sm:px-4"
            onClick={() => exportCandidates("xlsx")}
            type="button"
          >
            Export XLSX
          </button>
        </div>
      </header>

      <section
        aria-label="Candidate pipeline summary"
        className="mt-6 grid grid-cols-2 gap-3 xl:grid-cols-4"
      >
        {[
          {
            label: "Candidate profiles",
            value: totalCandidates,
            detail: "In talent pool",
            accent: "bg-blue-600",
          },
          {
            label: "In review",
            value: inReviewCount,
            detail: "Review and screening",
            accent: "bg-amber-500",
          },
          {
            label: "Interviews",
            value: interviewCount,
            detail: "Scheduled candidates",
            accent: "bg-violet-500",
          },
          {
            label: "Duplicate flags",
            value: duplicateCount,
            detail: "Needs recruiter review",
            accent: "bg-rose-500",
          },
        ].map((metric) => (
          <article
            className="relative overflow-hidden rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
            key={metric.label}
          >
            <span
              aria-hidden="true"
              className={`absolute inset-y-0 left-0 w-1 ${metric.accent}`}
            />
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {metric.label}
            </p>
            <div className="mt-2 flex items-end justify-between gap-2">
              <span className="text-2xl font-semibold tabular-nums text-slate-950 sm:text-3xl">
                {metric.value}
              </span>
              <span className="hidden text-right text-xs text-slate-500 sm:block">
                {metric.detail}
              </span>
            </div>
          </article>
        ))}
      </section>

      <section
        aria-label="Candidate search and filters"
        className="mt-6 overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm"
      >
        <div className="border-b border-slate-100 px-4 py-4 sm:px-6">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div>
              <h2 className="font-semibold text-slate-950">Talent directory</h2>
              <p className="mt-1 text-xs text-slate-500">
                Search by candidate, contact, skill, or location.
              </p>
            </div>
            <p
              aria-live="polite"
              className="text-sm text-slate-500"
              role="status"
            >
              Showing{" "}
              <span className="font-semibold text-slate-800">
                {filteredCandidates.length}
              </span>{" "}
              of {totalCandidates} profiles
            </p>
          </div>
          <div className="mt-4">
            <SearchBar
              className="w-full"
              label="Search candidates"
              onChange={(value) =>
                updateFilter(() => {
                  setQuery(value);
                })
              }
              placeholder="Name, email, phone, skill, or location..."
              value={query}
            />
          </div>
          <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-6">
            <label className="block text-xs font-semibold text-slate-600">
              Skill
              <select
                className={selectClassName}
                onChange={(event) =>
                  updateFilter(() => setSkillsFilter(event.currentTarget.value))
                }
                value={skillsFilter}
              >
                <option value="">All skills</option>
                {skillOptions.map((skill) => (
                  <option key={skill}>{skill}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Experience
              <select
                className={selectClassName}
                onChange={(event) =>
                  updateFilter(() =>
                    setExperienceFilter(event.currentTarget.value),
                  )
                }
                value={experienceFilter}
              >
                <option value="">Any experience</option>
                <option value="0-3">0–3 years</option>
                <option value="3-5">3–5 years</option>
                <option value="5-8">5–8 years</option>
                <option value="8+">8+ years</option>
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Location
              <select
                className={selectClassName}
                onChange={(event) =>
                  updateFilter(() => setLocationFilter(event.currentTarget.value))
                }
                value={locationFilter}
              >
                <option value="">All locations</option>
                {locationOptions.map((location) => (
                  <option key={location}>{location}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Current status
              <select
                className={selectClassName}
                onChange={(event) =>
                  updateFilter(() => setStatusFilter(event.currentTarget.value))
                }
                value={statusFilter}
              >
                <option value="">All statuses</option>
                {statusOptions.map((status) => (
                  <option key={status}>{status}</option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-semibold text-slate-600">
              Applied since
              <input
                className={selectClassName}
                onChange={(event) =>
                  updateFilter(() =>
                    setAppliedDateFrom(event.currentTarget.value),
                  )
                }
                type="date"
                value={appliedDateFrom}
              />
            </label>
            <label className="flex min-h-10 items-center gap-2.5 self-end rounded-lg border border-slate-200 px-3 py-2.5 text-xs font-semibold text-slate-700">
              <input
                checked={duplicatesOnly}
                className="size-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                onChange={(event) =>
                  updateFilter(() => setDuplicatesOnly(event.currentTarget.checked))
                }
                type="checkbox"
              />
              Duplicates only
            </label>
          </div>
          {hasFilters && (
            <button
              className="mt-3 text-xs font-semibold text-blue-700 hover:text-blue-900"
              onClick={clearFilters}
              type="button"
            >
              Clear all filters
            </button>
          )}
        </div>

        {exportMessage && (
          <p
            className="mx-4 mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-3 py-2 text-sm text-emerald-800 sm:mx-6"
            role="status"
          >
            {exportMessage}
          </p>
        )}

        <div className="divide-y divide-slate-100 md:hidden">
          {visibleCandidates.map((candidate) => (
            <article className="p-4" key={candidate.id}>
              <div className="flex items-start justify-between gap-3">
                <CandidateIdentity candidate={candidate} />
                <StatusBadge
                  label={candidate.status}
                  tone={getStatusTone(candidate.status)}
                />
              </div>
              {candidate.duplicateWarning && (
                <p className="mt-3 rounded-lg bg-amber-50 px-3 py-2 text-xs text-amber-900">
                  Duplicate review: {candidate.duplicateWarning}
                </p>
              )}
              <div className="mt-4 grid grid-cols-2 gap-3 text-sm">
                <p>
                  <span className="block text-xs text-slate-500">Experience</span>
                  <span className="mt-1 block font-medium text-slate-800">
                    {candidate.experienceYears} years
                  </span>
                </p>
                <p>
                  <span className="block text-xs text-slate-500">Location</span>
                  <span className="mt-1 block font-medium text-slate-800">
                    {candidate.location}
                  </span>
                </p>
                <p>
                  <span className="block text-xs text-slate-500">Notice period</span>
                  <span className="mt-1 block font-medium text-slate-800">
                    {candidate.noticePeriod}
                  </span>
                </p>
                <p>
                  <span className="block text-xs text-slate-500">Applications</span>
                  <span className="mt-1 block font-medium text-slate-800">
                    {candidate.totalApplications}
                  </span>
                </p>
              </div>
              <div className="mt-3 flex flex-wrap gap-1.5">
                {candidate.primarySkills.slice(0, 4).map((skill) => (
                  <span
                    className="rounded-full bg-slate-100 px-2.5 py-1 text-[11px] font-medium text-slate-700"
                    key={skill}
                  >
                    {skill}
                  </span>
                ))}
                {candidate.primarySkills.length > 4 && (
                  <span className="px-1 py-1 text-[11px] text-slate-500">
                    +{candidate.primarySkills.length - 4}
                  </span>
                )}
              </div>
              <Link
                className="mt-4 inline-flex min-h-10 w-full items-center justify-center rounded-lg border border-slate-200 text-sm font-semibold text-blue-700 transition hover:bg-blue-50"
                href={`/admin/candidates/${candidate.id}`}
              >
                View candidate profile
              </Link>
            </article>
          ))}
          {!visibleCandidates.length && (
            <p className="px-4 py-12 text-center text-sm text-slate-500">
              No candidates match these filters.
            </p>
          )}
        </div>

        <div className="hidden overflow-x-auto md:block">
          <table className="w-full min-w-[880px] text-left text-sm">
            <thead className="bg-slate-50 text-[11px] font-semibold uppercase tracking-wide text-slate-500">
              <tr>
                <th className="px-5 py-3.5">Candidate</th>
                <th className="px-4 py-3.5">Skills</th>
                <th className="px-4 py-3.5">Experience / location</th>
                <th className="px-4 py-3.5">Status</th>
                <th className="px-4 py-3.5">Applications</th>
                <th className="px-5 py-3.5 text-right">Profile</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100">
              {visibleCandidates.map((candidate) => (
                <tr className="transition hover:bg-slate-50/80" key={candidate.id}>
                  <td className="px-5 py-4">
                    <CandidateIdentity candidate={candidate} />
                    {candidate.duplicateWarning && (
                      <p className="ml-[52px] mt-1.5 text-[11px] font-medium text-amber-700">
                        Possible duplicate · review recommended
                      </p>
                    )}
                  </td>
                  <td className="px-4 py-4">
                    <div className="flex max-w-64 flex-wrap gap-1.5">
                      {candidate.primarySkills.slice(0, 3).map((skill) => (
                        <span
                          className="rounded-full bg-slate-100 px-2 py-1 text-[10px] font-medium text-slate-700"
                          key={skill}
                        >
                          {skill}
                        </span>
                      ))}
                      {candidate.primarySkills.length > 3 && (
                        <span className="px-1 py-1 text-[10px] text-slate-500">
                          +{candidate.primarySkills.length - 3}
                        </span>
                      )}
                    </div>
                  </td>
                  <td className="px-4 py-4">
                    <p className="font-medium text-slate-800">
                      {candidate.experienceYears} years
                    </p>
                    <p className="mt-1 text-xs text-slate-500">
                      {candidate.location}
                    </p>
                  </td>
                  <td className="px-4 py-4">
                    <StatusBadge
                      label={candidate.status}
                      tone={getStatusTone(candidate.status)}
                    />
                  </td>
                  <td className="px-4 py-4 font-semibold tabular-nums text-slate-800">
                    {candidate.totalApplications}
                  </td>
                  <td className="px-5 py-4 text-right">
                    <Link
                      className="inline-flex min-h-9 items-center rounded-lg px-3 text-xs font-semibold text-blue-700 transition hover:bg-blue-50"
                      href={`/admin/candidates/${candidate.id}`}
                    >
                      View profile
                    </Link>
                  </td>
                </tr>
              ))}
              {!visibleCandidates.length && (
                <tr>
                  <td
                    className="px-5 py-12 text-center text-sm text-slate-500"
                    colSpan={6}
                  >
                    No candidates match these filters.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>

        <div className="flex flex-col gap-3 border-t border-slate-100 px-4 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <p className="text-xs text-slate-500">
            Page {Math.min(currentPage, Math.max(totalPages, 1))} of{" "}
            {Math.max(totalPages, 1)}
          </p>
          {totalPages > 1 && (
            <Pagination
              currentPage={currentPage}
              onPageChange={setCurrentPage}
              totalPages={totalPages}
            />
          )}
        </div>
      </section>

      <p className="mt-3 text-xs leading-5 text-slate-500">
        Candidate directory currently uses sample records; authenticated
        candidate-management APIs are not available in the backend yet.
      </p>
    </main>
  );
}
