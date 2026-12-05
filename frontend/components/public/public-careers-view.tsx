"use client";

import { useEffect, useState } from "react";
import { CareerOpenRoles } from "@/components/public/career-open-roles";
import { getPublishedJobs } from "@/services/public-jobs.service";
import type { PublicJob } from "@/constants/public-content";

export function PublicCareersView() {
  const [jobs, setJobs] = useState<PublicJob[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    let cancelled = false;

    getPublishedJobs()
      .then((publishedJobs) => {
        if (!cancelled) setJobs(publishedJobs);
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

  if (error) {
    return (
      <p className="mt-8 rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800" role="alert">
        Current openings could not be loaded: {error}
      </p>
    );
  }

  if (!jobs) {
    return <p aria-live="polite" className="mt-8 text-sm text-slate-600">Loading published openings…</p>;
  }

  return <CareerOpenRoles jobs={jobs} />;
}
