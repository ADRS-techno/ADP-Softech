"use client";

import { EmptyState } from "@/components/ui/empty-state";

export function CandidateManagementView() {
  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 xl:px-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">
          Recruitment CRM <span className="mx-1 text-slate-300">/</span> Talent pool
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
          Candidate management
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
          Search and review candidate profiles in the recruitment pipeline.
        </p>
      </header>
      <section aria-label="Candidate directory" className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <EmptyState
          description="Candidate-management list and profile APIs are not available. No sample candidate records are displayed."
          title="Candidate directory unavailable"
        />
      </section>
    </main>
  );
}
