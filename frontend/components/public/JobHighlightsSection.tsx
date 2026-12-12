"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { getPublishedJobs } from "@/services/public-jobs.service";
import type { PublicJob } from "@/constants/public-content";

export function JobHighlightsSection() {
  const [featuredJobs, setFeaturedJobs] = useState<PublicJob[]>([]);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;
    getPublishedJobs()
      .then((jobs) => {
        if (!cancelled) setFeaturedJobs(jobs.slice(0, 9));
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setError(
            cause instanceof Error
              ? cause.message
              : "Unable to load current openings.",
          );
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  return (
    <section className="py-20 lg:py-24 bg-[#F1F8FB]/70 relative border-t border-[#DCE8ED]">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
        <div className="flex flex-col md:flex-row md:items-end md:justify-between gap-6">
          <div>
            <div className="flex items-center gap-2">
              <span className="h-0.5 w-6 bg-[oklch(39.8%_0.07_227.392)]" />
              <span className="text-xs font-bold uppercase tracking-wider text-[oklch(39.8%_0.07_227.392)]">
                Job Highlights
              </span>
            </div>
            <h2 className="mt-3 text-3xl font-extrabold tracking-tight text-[#152B38] sm:text-4xl">
              Featured Published Opportunities
            </h2>
            <p className="mt-3 text-sm text-[#4F6A78] max-w-xl">
              Browse approved public job openings. Apply directly without creating an account or logging in.
            </p>
          </div>

          <Link
            href="/careers"
            className="inline-flex items-center gap-2 rounded-full border border-[#DCE8ED] bg-white px-6 py-2.5 text-xs sm:text-sm font-semibold text-[#152B38] shadow-xs transition hover:border-[oklch(39.8%_0.07_227.392)] hover:bg-white"
          >
            View all openings
            <span aria-hidden="true">→</span>
          </Link>
        </div>

        {/* Featured Jobs Grid */}
        <div className="mt-12 grid gap-6 md:grid-cols-3">
          {featuredJobs.map((job) => (
            <article
              key={job.id}
              className={`flex flex-col justify-between rounded-3xl border bg-white p-6 shadow-sm transition hover:shadow-md ${
                job.status === "active"
                  ? "border-emerald-200 hover:border-emerald-300 hover:bg-emerald-50/30"
                  : job.status === "on_hold"
                    ? "border-amber-200 hover:border-amber-300 hover:bg-amber-50/30"
                    : "border-[#DCE8ED] hover:border-[oklch(39.8%_0.07_227.392)]/40"
              }`}
            >
              <div>
                <div className="flex items-center gap-2">
                  <span className="text-xs font-semibold text-[#17647B]">
                    {job.employmentType} • {job.workMode}
                  </span>
                </div>

                <h3 className="mt-4 text-lg font-bold text-[#152B38] line-clamp-1">
                  {job.title}
                </h3>

                <div className="mt-1.5">
                  {job.status === "active" ? (
                    <span className="inline-flex items-center rounded-full border border-emerald-300 bg-emerald-100 px-2.5 py-0.5 text-[11px] font-bold text-emerald-800">
                      Active
                    </span>
                  ) : job.status === "on_hold" ? (
                    <span className="inline-flex items-center rounded-full border border-amber-300 bg-amber-100 px-2.5 py-0.5 text-[11px] font-bold text-amber-800">
                      On Hold
                    </span>
                  ) : (
                    <span className="inline-flex items-center rounded-full border border-red-200 bg-red-50 px-2.5 py-0.5 text-[11px] font-semibold text-red-700">
                      Closed
                    </span>
                  )}
                </div>

                <p className="mt-1.5 text-xs text-[#607D8B]">
                  {job.location}
                  {job.experience !== "0 Years" && job.experience !== "0-0 Years" && (
                    <> • {job.experience}</>
                  )}
                </p>

                <p className="mt-3 text-sm text-[#3E5866] line-clamp-2 leading-relaxed">
                  {job.summary}
                </p>

                {/* Skills tags */}
                <div className="mt-4 flex flex-wrap gap-1.5">
                  {job.skills.slice(0, 3).map((skill) => (
                    <span
                      key={skill}
                      className="rounded-md bg-[#F1F8FB] px-2 py-0.5 text-[11px] font-medium text-[#152B38] border border-[#DCE8ED]"
                    >
                      {skill}
                    </span>
                  ))}
                </div>
              </div>

              <div className="mt-6 pt-4 border-t border-[#DCE8ED] flex items-center justify-between gap-3">
                <Link
                  href={`/careers/${encodeURIComponent(job.jobId)}`}
                  className="text-xs font-semibold text-[#07394B] hover:text-[oklch(39.8%_0.07_227.392)] transition"
                >
                  View Details
                </Link>

                <Link
                  href={`/submit-resume?jobId=${encodeURIComponent(job.jobId)}`}
                  className="inline-flex items-center justify-center rounded-full bg-[oklch(39.8%_0.07_227.392)] px-4 py-1.5 text-xs font-semibold text-white transition hover:bg-[#07394B]"
                >
                  Apply Now
                </Link>
              </div>
            </article>
          ))}
        </div>
        {error && (
          <p className="mt-5 text-sm text-rose-700" role="alert">
            Current openings could not be loaded: {error}
          </p>
        )}
        {!error && featuredJobs.length === 0 && (
          <p className="mt-5 text-sm text-slate-600">
            No published opportunities are available right now.
          </p>
        )}
      </div>
    </section>
  );
}
