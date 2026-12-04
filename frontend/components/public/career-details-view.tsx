"use client";

import Link from "next/link";
import { useEffect, useState } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import type { PublicJob } from "@/constants/public-content";
import { getPublishedJob } from "@/services/public-jobs.service";

export function CareerDetailsView({ jobId }: { jobId: string }) {
  const [retry, setRetry] = useState(0);
  const [result, setResult] = useState<{
    jobId: string;
    retry: number;
    job: PublicJob | null;
    error: string;
  } | null>(null);
  const hasCurrentResult = result?.jobId === jobId && result.retry === retry;
  const job = hasCurrentResult ? result.job : undefined;
  const error = hasCurrentResult ? result.error : "";

  useEffect(() => {
    let cancelled = false;

    getPublishedJob(jobId)
      .then((publishedJob) => {
        if (!cancelled) {
          setResult({ jobId, retry, job: publishedJob, error: "" });
        }
      })
      .catch((cause: unknown) => {
        if (!cancelled) {
          setResult({
            jobId,
            retry,
            job: null,
            error:
              cause instanceof Error
                ? cause.message
                : "Unable to load this opportunity.",
          });
        }
      });

    return () => {
      cancelled = true;
    };
  }, [jobId, retry]);

  if (error) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-20">
        <p className="text-sm text-rose-700" role="alert">
          This opportunity could not be loaded: {error}
        </p>
        <button
          className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white"
          onClick={() => setRetry((value) => value + 1)}
          type="button"
        >
          Try again
        </button>
      </main>
    );
  }

  if (job === undefined) {
    return (
      <main className="flex min-h-96 items-center justify-center">
        <LoadingSpinner label="Loading career opportunity..." />
      </main>
    );
  }

  if (job === null) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-20">
        <h1 className="text-2xl font-semibold text-slate-950">
          Opportunity not found
        </h1>
        <p className="mt-3 text-sm text-slate-600">
          This job is not published or is no longer accepting applications.
        </p>
        <Link className="mt-5 inline-flex text-sm font-semibold text-blue-700" href="/careers">
          Browse current openings
        </Link>
      </main>
    );
  }

  return (
    <main className="min-h-screen bg-[#F1F8FB]">
      <section className="bg-gradient-to-r from-[#07394B] to-[#102D42] text-white">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 sm:py-18 lg:px-8">
          <Link className="text-xs font-semibold text-[#14B8C4] hover:text-white" href="/careers">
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
          </div>
          <h1 className="mt-4 max-w-4xl text-3xl font-extrabold tracking-tight sm:text-4xl lg:text-5xl">
            {job.title}
          </h1>
          <p className="mt-4 text-xs text-[#DCEFF5]/90 sm:text-sm">
            {job.location} · {job.workMode} · {job.employmentType} · Experience: {job.experience}
          </p>
          <p className="mt-3 text-sm text-blue-200">
            Applications close {job.deadline}
          </p>
        </div>
      </section>

      <div className="mx-auto grid max-w-7xl gap-10 px-4 py-14 sm:px-6 sm:py-16 lg:grid-cols-[minmax(0,1fr)_22rem] lg:px-8">
        <article className="space-y-10 rounded-3xl border border-[#DCE8ED] bg-white p-6 shadow-sm sm:p-10">
          <section>
            <h2 className="text-xl font-bold text-[#152B38]">About the Role</h2>
            <p className="mt-4 text-sm leading-relaxed text-[#3E5866] sm:text-base">
              {job.description}
            </p>
          </section>
          {job.responsibilities.length > 0 && (
            <section className="border-t border-[#DCE8ED] pt-8">
              <h2 className="text-xl font-bold text-[#152B38]">Key Responsibilities</h2>
              <ul className="mt-4 list-disc space-y-3 pl-5 text-sm leading-relaxed text-[#3E5866] sm:text-base">
                {job.responsibilities.map((item) => <li key={item}>{item}</li>)}
              </ul>
            </section>
          )}
          {job.requirements.length > 0 && (
            <section className="border-t border-[#DCE8ED] pt-8">
              <h2 className="text-xl font-bold text-[#152B38]">Required Qualifications &amp; Skills</h2>
              <ul className="mt-4 list-disc space-y-3 pl-5 text-sm leading-relaxed text-[#3E5866] sm:text-base">
                {job.requirements.map((item) => <li key={item}>{item}</li>)}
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
                  <span className="rounded-lg bg-[#DCEFF5] px-3 py-1 text-xs font-semibold text-[#07394B]" key={skill}>
                    {skill}
                  </span>
                ))}
              </div>
            </section>
          )}
        </article>
        <aside className="h-fit rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
          <p className="text-sm font-semibold text-slate-950">Interested in this role?</p>
          <p className="mt-2 text-sm leading-6 text-slate-600">
            Share your resume and our recruitment team can learn more about your experience.
          </p>
          <Link
            className="mt-6 inline-flex w-full items-center justify-center rounded-lg bg-blue-700 px-4 py-3 text-sm font-semibold text-white hover:bg-blue-800"
            href={`/submit-resume?jobId=${encodeURIComponent(job.jobId)}&jobTitle=${encodeURIComponent(job.title)}`}
          >
            Submit your resume
          </Link>
        </aside>
      </div>
    </main>
  );
}
