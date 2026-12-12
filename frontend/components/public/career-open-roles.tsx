"use client";

import Link from "next/link";
import { useMemo, useState } from "react";
import { CustomSelect } from "@/components/ui/custom-select";
import { EmptyState } from "@/components/ui/empty-state";
import type { PublicJob } from "@/constants/public-content";

type CareerOpenRolesProps = {
  jobs: readonly PublicJob[];
};

const filterLabelClasses =
  "block text-[11px] font-bold uppercase tracking-wider text-[#17647B]";

const baseControlClasses =
  "w-full rounded-xl border text-xs sm:text-sm outline-none transition-all duration-150 focus:border-[oklch(39.8%_0.07_227.392)] focus:bg-white focus:ring-3 focus:ring-[#DCEFF5]";

function getControlStateClasses(isActive: boolean): string {
  return isActive
    ? "border-[oklch(39.8%_0.07_227.392)]/60 bg-[#F1F8FB] font-semibold text-[#07394B] hover:border-[oklch(39.8%_0.07_227.392)]"
    : "border-[#DCE8ED] bg-[#F8FCFD] text-[#152B38] hover:border-[#9EC6D4] hover:bg-white";
}

export function CareerOpenRoles({ jobs }: CareerOpenRolesProps) {
  const [query, setQuery] = useState("");
  const [location, setLocation] = useState("");
  const [employmentType, setEmploymentType] = useState("");
  const [workMode, setWorkMode] = useState("");
  const [experience, setExperience] = useState("");

  const locations = useMemo(
    () => [...new Set(jobs.map((job) => job.location))].sort(),
    [jobs],
  );
  const employmentTypes = useMemo(
    () => [...new Set(jobs.map((job) => job.employmentType))].sort(),
    [jobs],
  );
  const workModes = useMemo(
    () => [...new Set(jobs.map((job) => job.workMode))].sort(),
    [jobs],
  );
  const experienceRanges = useMemo(
    () => [...new Set(jobs.map((job) => job.experience))].filter(exp => exp !== "0 Years" && exp !== "0-0 Years").sort(),
    [jobs],
  );

  const filteredJobs = useMemo(() => {
    const searchTerm = query.trim().toLowerCase();

    return jobs.filter((job) => {
      const matchesSearch =
        searchTerm.length === 0 ||
        [
          job.title,
          job.department ?? "",
          job.location,
          job.summary,
          ...job.skills,
        ].some((value) => value.toLowerCase().includes(searchTerm));

      const matchesEmploymentType =
        !employmentType ||
        (employmentType === "Remote" || employmentType === "Hybrid"
          ? job.workMode.toLowerCase() === employmentType.toLowerCase() ||
            job.employmentType.toLowerCase() === employmentType.toLowerCase()
          : job.employmentType.toLowerCase() === employmentType.toLowerCase());

      return (
        matchesSearch &&
        (!location || job.location === location) &&
        matchesEmploymentType &&
        (!workMode || job.workMode === workMode) &&
        (!experience || job.experience === experience)
      );
    });
  }, [employmentType, experience, jobs, location, query, workMode]);

  const activeFilterCount = [
    query.trim().length > 0,
    location !== "",
    employmentType !== "",
    workMode !== "",
    experience !== "",
  ].filter(Boolean).length;

  const hasActiveFilters = activeFilterCount > 0;

  function clearFilters() {
    setQuery("");
    setLocation("");
    setEmploymentType("");
    setWorkMode("");
    setExperience("");
  }

  return (
    <div className="mt-8 grid gap-8 lg:grid-cols-[18rem_minmax(0,1fr)]">
      {/* Filter Sidebar */}
      <aside
        aria-labelledby="career-filter-heading"
        className="h-fit rounded-3xl border border-[#DCE8ED] bg-white p-5 sm:p-6 shadow-sm lg:sticky lg:top-24"
        style={{
          boxShadow: "0 4px 18px -4px rgba(7, 57, 75, 0.06)",
        }}
      >
        <div className="flex items-center justify-between gap-3 border-b border-[#E8F0F3] pb-4">
          <div className="flex items-center gap-2">
            <svg
              className="h-4 w-4 text-[oklch(39.8%_0.07_227.392)]"
              fill="none"
              viewBox="0 0 24 24"
              stroke="currentColor"
              strokeWidth="2"
              aria-hidden="true"
            >
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                d="M3 4a1 1 0 011-1h16a1 1 0 011 1v2.586a1 1 0 01-.293.707l-6.414 6.414a1 1 0 00-.293.707V17l-4 4v-6.586a1 1 0 00-.293-.707L3.293 7.293A1 1 0 013 6.586V4z"
              />
            </svg>
            <h3
              className="text-xs font-extrabold uppercase tracking-wider text-[#152B38]"
              id="career-filter-heading"
            >
              Refine Search
            </h3>
            {hasActiveFilters && (
              <span className="inline-flex h-5 min-w-5 items-center justify-center rounded-full bg-[#DCEFF5] px-1.5 text-[11px] font-bold text-[#07394B]">
                {activeFilterCount}
              </span>
            )}
          </div>
          {hasActiveFilters && (
            <button
              className="rounded-full px-2.5 py-1 text-xs font-semibold text-[oklch(39.8%_0.07_227.392)] transition hover:bg-[#F1F8FB] hover:text-[#07394B] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[oklch(39.8%_0.07_227.392)]"
              onClick={clearFilters}
              type="button"
            >
              Clear all
            </button>
          )}
        </div>

        <div className="mt-5 space-y-4">
          {/* Search Input */}
          <div>
            <label className={filterLabelClasses} htmlFor="career-search-input">
              Search roles or skills
            </label>
            <div className="relative mt-1.5">
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute inset-y-0 left-3.5 flex items-center transition-colors ${
                  query.trim().length > 0 ? "text-[#07394B]" : "text-[#607D8B]"
                }`}
              >
                <svg
                  className="h-4 w-4"
                  fill="none"
                  viewBox="0 0 24 24"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path
                    strokeLinecap="round"
                    strokeLinejoin="round"
                    d="M21 21l-4.35-4.35m1.85-5.15a7 7 0 11-14 0 7 7 0 0114 0z"
                  />
                </svg>
              </span>
              <input
                autoComplete="off"
                className={`${baseControlClasses} ${getControlStateClasses(query.trim().length > 0)} py-2.5 pl-10 ${query.length > 0 ? "pr-9" : "pr-3.5"} placeholder:text-[#607D8B]/75`}
                id="career-search-input"
                name="search"
                onChange={(event) => setQuery(event.currentTarget.value)}
                placeholder="e.g. React, DevOps, BPO"
                type="text"
                value={query}
              />
              {query.length > 0 && (
                <button
                  aria-label="Clear search query"
                  className="absolute inset-y-0 right-2.5 flex items-center rounded-full px-1 text-[#607D8B] transition hover:text-[#07394B] focus-visible:outline-2 focus-visible:outline-[oklch(39.8%_0.07_227.392)]"
                  onClick={() => setQuery("")}
                  type="button"
                >
                  <svg
                    className="h-3.5 w-3.5"
                    fill="none"
                    viewBox="0 0 24 24"
                    stroke="currentColor"
                    strokeWidth="2.4"
                  >
                    <path strokeLinecap="round" strokeLinejoin="round" d="M6 18L18 6M6 6l12 12" />
                  </svg>
                </button>
              )}
            </div>
          </div>

          <CustomSelect
            id="career-location-filter"
            label="Location"
            onChange={setLocation}
            options={locations}
            placeholder="All Locations"
            value={location}
          />

          <CustomSelect
            id="career-employment-filter"
            label="Employment Type"
            onChange={setEmploymentType}
            options={employmentTypes}
            placeholder="All Types"
            value={employmentType}
          />

          <CustomSelect
            id="career-work-mode-filter"
            label="Work Mode"
            onChange={setWorkMode}
            options={workModes}
            placeholder="All work modes"
            value={workMode}
          />

          <CustomSelect
            id="career-experience-filter"
            label="Experience"
            onChange={setExperience}
            options={experienceRanges}
            placeholder="All experience ranges"
            value={experience}
          />
        </div>
      </aside>

      {/* Roles List */}
      <div>
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <h3 className="text-lg font-bold text-[#152B38]">
            Published Openings
          </h3>
          <p
            aria-live="polite"
            className="text-xs text-[#607D8B]"
            role="status"
          >
            Showing {filteredJobs.length} of {jobs.length} approved roles
          </p>
        </div>

        {filteredJobs.length > 0 ? (
          <div className="mt-4 space-y-4">
            {filteredJobs.map((job) => (
              <article
                className="rounded-3xl border border-[#DCE8ED] bg-white p-5 sm:p-6 shadow-sm transition hover:border-[oklch(39.8%_0.07_227.392)]/40 hover:shadow-md"
                key={job.id}
              >
                <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="rounded-full bg-[oklch(39.8%_0.07_227.392)] px-2.5 py-0.5 text-[11px] font-bold text-white">
                        {job.id}
                      </span>
                      {job.department && (
                        <span className="rounded-full bg-[#DCEFF5] px-3 py-0.5 text-xs font-semibold text-[#07394B]">
                          {job.department}
                        </span>
                      )}
                      <span className="rounded-full bg-[#F1F8FB] px-2.5 py-0.5 text-xs text-[#4F6A78] border border-[#DCE8ED]">
                        {job.employmentType} • {job.workMode}
                      </span>
                    </div>

                    <h4 className="mt-3 text-xl font-bold text-[#152B38]">
                      {job.title}
                    </h4>
                    <div className="mt-1.5">
                      {job.isActive ? (
                        <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-0.5 text-[11px] font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                          Active
                        </span>
                      ) : (
                        <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700 ring-1 ring-inset ring-red-600/20">
                          Inactive
                        </span>
                      )}
                    </div>

                    <p className="mt-1 text-xs text-[#607D8B]">
                      {job.location}
                      {job.experience !== "0 Years" && job.experience !== "0-0 Years" && (
                        <> • Experience: {job.experience}</>
                      )}
                    </p>

                    <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#3E5866]">
                      {job.summary}
                    </p>

                    {/* Skill Badges */}
                    <div className="mt-3.5 flex flex-wrap gap-1.5">
                      {job.skills.map((skill) => (
                        <span
                          key={skill}
                          className="rounded-md bg-[#F1F8FB] px-2 py-0.5 text-[11px] font-medium text-[#152B38] border border-[#DCE8ED]"
                        >
                          {skill}
                        </span>
                      ))}
                    </div>
                  </div>

                  {/* Actions */}
                  <div className="flex flex-row sm:flex-col items-center sm:items-end gap-2.5 shrink-0 pt-2 sm:pt-0">
                    <Link
                      className="rounded-full bg-[oklch(39.8%_0.07_227.392)] px-5 py-2 text-xs font-semibold text-white transition hover:bg-[#07394B]"
                      href={`/submit-resume?jobId=${job.id}`}
                    >
                      Apply Now
                    </Link>

                    <Link
                      className="rounded-full border border-[#DCE8ED] bg-[#F1F8FB] px-4 py-2 text-xs font-semibold text-[#152B38] transition hover:bg-[#DCEFF5]"
                      href={`/careers/${job.id}`}
                    >
                      View Details
                    </Link>
                  </div>
                </div>
              </article>
            ))}
          </div>
        ) : (
          <div className="mt-4">
            <EmptyState
              action={
                <button
                  className="rounded-full border border-[oklch(39.8%_0.07_227.392)] px-4 py-2 text-xs font-semibold text-[oklch(39.8%_0.07_227.392)] hover:bg-[#DCEFF5]"
                  onClick={clearFilters}
                  type="button"
                >
                  Clear filters
                </button>
              }
              description="Try another keyword or reset the selected filters."
              title="No matching opportunities"
            />
          </div>
        )}
      </div>
    </div>
  );
}
