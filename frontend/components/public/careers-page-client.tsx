"use client";

import { useCallback, useEffect, useState } from "react";
import { CareerOpenRoles } from "@/components/public/career-open-roles";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import type { PublicJob } from "@/constants/public-content";
import { fetchPublicJobs, PublicApiError } from "@/services/public-api";

export function CareersPageClient() {
  const [jobs, setJobs] = useState<PublicJob[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);

  const loadJobs = useCallback(async () => {
    setIsLoading(true);
    setErrorMessage(null);
    try {
      const result = await fetchPublicJobs({ limit: 100 });
      setJobs(result.jobs);
    } catch (error) {
      const message =
        error instanceof PublicApiError
          ? error.message
          : "Unable to load published job openings right now. Please try again.";
      setErrorMessage(message);
      setJobs([]);
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    let active = true;
    fetchPublicJobs({ limit: 100 })
      .then((result) => {
        if (!active) return;
        setJobs(result.jobs);
        setErrorMessage(null);
      })
      .catch((error) => {
        if (!active) return;
        const message =
          error instanceof PublicApiError
            ? error.message
            : "Unable to load published job openings right now. Please try again.";
        setErrorMessage(message);
        setJobs([]);
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  if (isLoading) {
    return (
      <div className="flex min-h-64 items-center justify-center rounded-3xl border border-[#DCE8ED] bg-white p-10 shadow-sm">
        <LoadingSpinner label="Loading published job openings..." />
      </div>
    );
  }

  if (errorMessage) {
    return (
      <div
        className="rounded-3xl border border-rose-200 bg-white p-8 text-center shadow-sm"
        role="alert"
      >
        <h2 className="text-lg font-bold text-[#152B38]">
          Unable to load open positions
        </h2>
        <p className="mt-2 text-sm text-[#4F6A78]">{errorMessage}</p>
        <button
          type="button"
          onClick={() => void loadJobs()}
          className="mt-5 inline-flex items-center rounded-full bg-[oklch(39.8%_0.07_227.392)] px-6 py-2.5 text-xs sm:text-sm font-semibold text-white transition hover:bg-[#07394B]"
        >
          Retry
        </button>
      </div>
    );
  }

  return <CareerOpenRoles jobs={jobs} />;
}
