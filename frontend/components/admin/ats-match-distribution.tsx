"use client";

import { useCallback } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useAsyncData } from "@/hooks/use-async-data";
import { getATSDistribution } from "@/services/ats.service";
import type {
  ATSDistributionReport,
  ATSReportFilters,
} from "@/types/admin-workflows";

type AtsMatchDistributionProps = {
  title?: string;
  description?: string;
  filters?: ATSReportFilters;
  report?: ATSDistributionReport;
};

export function AtsMatchDistribution({
  title = "ATS Match Distribution",
  description = "Distribution of completed ATS analyses",
  filters,
  report,
}: AtsMatchDistributionProps) {
  const fetcher = useCallback(() => getATSDistribution(filters), [filters]);
  const {
    data: fetchedReport,
    isLoading,
    error,
    refetch,
  } = useAsyncData(fetcher, !report);
  const data = report ?? fetchedReport;

  if (isLoading && !report) {
    return <LoadingSpinner label="Loading ATS distribution..." />;
  }
  if (error || !data) {
    return (
      <div className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800">
        <p>{error ?? "ATS distribution is unavailable."}</p>
        <button
          className="mt-2 font-semibold underline"
          onClick={() => void refetch()}
          type="button"
        >
          Retry
        </button>
      </div>
    );
  }

  const bands = [
    {
      label: "Strong match",
      range: `≥ ${data.scoreBands.strongMatchMin}`,
      value: data.strongMatch,
      color: "bg-emerald-500",
    },
    {
      label: "Good match",
      range: `≥ ${data.scoreBands.goodMatchMin} and < ${data.scoreBands.strongMatchMin}`,
      value: data.goodMatch,
      color: "bg-blue-600",
    },
    {
      label: "Moderate match",
      range: `≥ ${data.scoreBands.moderateMatchMin} and < ${data.scoreBands.goodMatchMin}`,
      value: data.moderateMatch,
      color: "bg-amber-500",
    },
    {
      label: "Low match",
      range: `< ${data.scoreBands.moderateMatchMin}`,
      value: data.lowMatch,
      color: "bg-rose-500",
    },
  ];

  return (
    <div className="space-y-4">
      <section
        aria-label="ATS key performance indicators"
        className="grid grid-cols-2 gap-3 xl:grid-cols-5"
      >
        {[
          {
            label: "Analyzed",
            value: data.total,
            note: "Latest per application",
            tone: "text-slate-950",
          },
          {
            label: "Strong match",
            value: data.strongMatch,
            note: `≥ ${data.scoreBands.strongMatchMin} · ${data.total ? Math.round((data.strongMatch / data.total) * 100) : 0}%`,
            tone: "text-emerald-800",
          },
          {
            label: "Good match",
            value: data.goodMatch,
            note: `≥ ${data.scoreBands.goodMatchMin} · ${data.total ? Math.round((data.goodMatch / data.total) * 100) : 0}%`,
            tone: "text-blue-800",
          },
          {
            label: "Moderate match",
            value: data.moderateMatch,
            note: `≥ ${data.scoreBands.moderateMatchMin} · ${data.total ? Math.round((data.moderateMatch / data.total) * 100) : 0}%`,
            tone: "text-amber-800",
          },
          {
            label: "Low match",
            value: data.lowMatch,
            note: `${data.total ? Math.round((data.lowMatch / data.total) * 100) : 0}% of analyses`,
            tone: "text-rose-800",
          },
        ].map((metric) => (
          <article
            className="rounded-xl border border-slate-200 bg-white p-4 shadow-sm sm:p-5"
            key={metric.label}
          >
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              {metric.label}
            </p>
            <p className={`mt-2 text-2xl font-semibold tabular-nums ${metric.tone}`}>
              {metric.value.toLocaleString()}
            </p>
            <p className="mt-1 text-[11px] text-slate-500">{metric.note}</p>
          </article>
        ))}
      </section>

      <section
        aria-labelledby="ats-distribution-heading"
        className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm sm:p-6"
      >
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
              Score band breakdown
            </p>
            <h2
              className="mt-1 text-lg font-semibold text-slate-950"
              id="ats-distribution-heading"
            >
              {title}
            </h2>
            <p className="mt-1 text-sm text-slate-500">{description}</p>
          </div>
          <p className="text-sm text-slate-500">
            <span className="font-semibold tabular-nums text-slate-900">
              {data.total.toLocaleString()}
            </span>{" "}
            analyses evaluated
          </p>
        </div>
        <ul className="mt-6 grid gap-4 md:grid-cols-2">
          {bands.map((band) => {
            const percentage = data.total
              ? Math.round((band.value / data.total) * 100)
              : 0;
            return (
              <li key={band.label}>
                <div className="mb-2 flex items-center justify-between gap-4 text-sm">
                  <span className="font-semibold text-slate-700">
                    {band.label}
                  </span>
                  <span className="flex items-center gap-2 text-xs text-slate-500">
                    {band.range}
                    <span className="tabular-nums text-slate-600">
                      <span className="font-semibold text-slate-900">{band.value}</span>{" "}
                      · {percentage}%
                    </span>
                  </span>
                </div>
                <div
                  aria-label={`${band.label}: ${percentage}%`}
                  aria-valuemax={100}
                  aria-valuemin={0}
                  aria-valuenow={percentage}
                  className="h-2.5 overflow-hidden rounded-full bg-slate-100"
                  role="progressbar"
                >
                  <div
                    className={`h-full ${band.color}`}
                    style={{ width: `${percentage}%` }}
                  />
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </div>
  );
}
