"use client";

import Link from "next/link";
import { useCallback, useEffect, useState } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import type { PublicJob } from "@/constants/public-content";
import { fetchPublicJobById, PublicApiError } from "@/services/public-api";

type CareerDetailsClientProps = {
  jobId: string;
};

export function CareerDetailsClient({ jobId }: CareerDetailsClientProps) {
  const [job, setJob] = useState<PublicJob | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [notFoundError, setNotFoundError] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadJob = useCallback(async () => {
    setIsLoading(true);
    setNotFoundError(false);
    setErrorMessage(null);
    try {
      const data = await fetchPublicJobById(jobId);
      setJob(data);
    } catch (error) {
      if (error instanceof PublicApiError && (error.status === 404 || error.status === 400)) {
        setNotFoundError(true);
      } else {
        setErrorMessage(
          error instanceof PublicApiError
            ? error.message
            : "Unable to load this job opportunity right now.",
        );
      }
      setJob(null);
    } finally {
      setIsLoading(false);
    }
  }, [jobId]);

  useEffect(() => {
    let active = true;
    fetchPublicJobById(jobId)
      .then((data) => {
        if (!active) return;
        setJob(data);
        setNotFoundError(false);
        setErrorMessage(null);
      })
      .catch((error) => {
        if (!active) return;
        if (
          error instanceof PublicApiError &&
          (error.status === 404 || error.status === 400)
        ) {
          setNotFoundError(true);
        } else {
          setErrorMessage(
            error instanceof PublicApiError
              ? error.message
              : "Unable to load this job opportunity right now.",
          );
        }
        setJob(null);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [jobId]);

  if (isLoading) {
    return (
      <main className="flex min-h-96 items-center justify-center bg-[#F1F8FB]">
        <LoadingSpinner label="Loading career opportunity..." />
      </main>
    );
  }

  if (notFoundError) {
    return (
      <main className="min-h-[60vh] bg-[#F1F8FB] px-4 py-16">
        <div className="mx-auto max-w-2xl rounded-3xl border border-[#DCE8ED] bg-white p-8 text-center shadow-sm">
          <p className="text-xs font-bold uppercase tracking-wider text-[#17647B]">
            Job Unavailable
          </p>
          <h1 className="mt-2 text-2xl font-extrabold text-[#152B38]">
            This job opening is not available
          </h1>
          <p className="mt-3 text-sm text-[#4F6A78]">
            The Job ID <span className="font-semibold text-[#152B38]">{jobId}</span> may be closed, expired, unpublished, or invalid.
          </p>
          <Link
            href="/careers"
            className="mt-6 inline-flex items-center rounded-full bg-[oklch(39.8%_0.07_227.392)] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#07394B]"
          >
            Browse Open Positions →
          </Link>
        </div>
      </main>
    );
  }

  if (errorMessage || !job) {
    return (
      <main className="min-h-[60vh] bg-[#F1F8FB] px-4 py-16">
        <div className="mx-auto max-w-2xl rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-sm" role="alert">
          <h1 className="text-xl font-bold text-[#152B38]">
            Unable to load job details
          </h1>
          <p className="mt-2 text-sm text-[#4F6A78]">{errorMessage}</p>
          <div className="mt-6 flex flex-wrap justify-center gap-3">
            <button
              type="button"
              onClick={() => void loadJob()}
              className="rounded-full bg-[oklch(39.8%_0.07_227.392)] px-6 py-2.5 text-sm font-semibold text-white transition hover:bg-[#07394B]"
            >
              Retry
            </button>
            <Link
              href="/careers"
              className="rounded-full border border-[#DCE8ED] bg-white px-6 py-2.5 text-sm font-semibold text-[#152B38] transition hover:bg-[#F1F8FB]"
            >
              Back to Careers
            </Link>
          </div>
        </div>
      </main>
    );
  }

  return (
    <main className="bg-[#F1F8FB] min-h-screen">
      {/* Header Banner */}
      <section className="bg-gradient-to-r from-[#07394B] to-[#102D42] text-white">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-14 sm:py-18">
          <Link
            className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#14B8C4] hover:text-white transition"
            href="/careers"
          >
            ← Back to all openings
          </Link>

          <div className="mt-6 flex flex-wrap items-center gap-2.5">
            <span className="rounded-full bg-[oklch(39.8%_0.07_227.392)] px-3 py-1 text-xs font-bold text-white">
              {job.jobId}
            </span>
            {job.department && (
              <span className="rounded-full bg-white/15 px-3 py-1 text-xs font-semibold text-[#DCEFF5]">
                {job.department}
              </span>
            )}
            {job.isActive ? (
              <span className="inline-flex items-center rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-700 ring-1 ring-inset ring-emerald-600/20">
                Active
              </span>
            ) : (
              <span className="inline-flex items-center rounded-full bg-red-50 px-2.5 py-1 text-xs font-semibold text-red-700 ring-1 ring-inset ring-red-600/20">
                Inactive
              </span>
            )}
          </div>

          <h1 className="mt-4 max-w-4xl text-3xl sm:text-4xl lg:text-5xl font-extrabold tracking-tight">
            {job.title}
          </h1>

          <p className="mt-4 text-xs sm:text-sm text-[#DCEFF5]/90">
            {job.location} • {job.workMode} • {job.employmentType}
            {job.experience !== "0 Years" && job.experience !== "0-0 Years" && (
              <> • Experience: {job.experience}</>
            )}
          </p>
          <p className="mt-3 text-sm text-blue-200">
            Job ID: {job.jobId}
            {job.experience !== "0 Years" && job.experience !== "0-0 Years" && (
              <> · {job.experience} experience</>
            )}
            {job.deadline && <> · Applications close {job.deadline}</>}
          </p>
        </div>
      </section>

      {/* Details & Apply Layout */}
      <div className="mx-auto grid max-w-7xl gap-10 px-4 sm:px-6 lg:px-8 py-14 sm:py-16 lg:grid-cols-[minmax(0,1fr)_22rem]">
        <article className="space-y-10 rounded-3xl border border-[#DCE8ED] bg-white p-6 sm:p-10 shadow-sm">
          <section>
            <h2 className="text-xl font-bold text-[#152B38]">About the Role</h2>
            <div 
              className="mt-4 space-y-4 leading-relaxed text-[#3E5866] text-sm sm:text-base"
              dangerouslySetInnerHTML={{ 
                __html: job.description
                  .split('\n')
                  .filter(line => line.trim() !== '')
                  .map(line => `<p>${line.replace(/\s+/g, ' ')}</p>`)
                  .join('') 
              }} 
            />
          </section>

          {job.responsibilities.length > 0 && (
            <section className="border-t border-[#DCE8ED] pt-8">
              <h2 className="text-xl font-bold text-[#152B38]">
                Key Responsibilities
              </h2>
              <ul className="mt-4 list-disc space-y-3 pl-5 text-sm sm:text-base leading-relaxed text-[#3E5866] marker:text-[oklch(39.8%_0.07_227.392)]">
                {job.responsibilities.map((resp) => (
                  <li key={resp}>{resp}</li>
                ))}
              </ul>
            </section>
          )}

          {job.requirements.length > 0 && (
            <section className="border-t border-[#DCE8ED] pt-8">
              <h2 className="text-xl font-bold text-[#152B38]">
                Required Qualifications &amp; Skills
              </h2>
              <ul className="mt-4 list-disc space-y-3 pl-5 text-sm sm:text-base leading-relaxed text-[#3E5866] marker:text-[oklch(39.8%_0.07_227.392)]">
                {job.requirements.map((req) => (
                  <li key={req}>{req}</li>
                ))}
              </ul>
            </section>
          )}

          {job.skills.length > 0 && (
            <section className="border-t border-[#DCE8ED] pt-8">
              <h2 className="text-sm font-bold uppercase tracking-wider text-[#152B38]">
                Target Technologies &amp; Competencies
              </h2>
              <div className="mt-3 flex flex-wrap gap-2">
                {job.skills.map((skill) => (
                  <span
                    key={skill}
                    className="rounded-lg bg-[#DCEFF5] px-3 py-1 text-xs font-semibold text-[#07394B]"
                  >
                    {skill}
                  </span>
                ))}
              </div>
            </section>
          )}
        </article>

        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold text-slate-950">
            Interested in this role?
          </p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Share your resume and our recruitment team will review your application for{" "}
            <span className="font-semibold text-[#152B38]">{job.jobId}</span>.
          </p>
          <Link
            className="mt-6 inline-flex w-full items-center justify-center rounded-lg bg-[oklch(39.8%_0.07_227.392)] px-4 py-3 text-sm font-semibold text-white transition hover:bg-[#07394B]"
            href={`/submit-resume?jobId=${encodeURIComponent(job.jobId)}&jobTitle=${encodeURIComponent(job.title)}`}
          >
            Submit your resume
          </Link>
        </aside>
      </div>
    </main>
  );
}
