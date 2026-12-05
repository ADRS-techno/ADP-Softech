import { AtsMatchDistribution } from "@/components/admin/ats-match-distribution";
import { AtsReportsLiveView } from "@/components/admin/ats-reports-live-view";

export const instant = false;

export default function AdminAtsPage() {
  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 xl:px-8">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
        <div>
          <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">
            Recruitment CRM <span className="mx-1 text-slate-300">/</span>{" "}
            Decision support
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
            ATS operations
          </h1>
          <p className="mt-2 max-w-2xl text-sm leading-6 text-slate-600 sm:text-base">
            Manage the analysis queue, review completed results, and move each
            candidate assessment through the recruiter workflow.
          </p>
        </div>
      </div>

      <div className="mt-8">
        <AtsMatchDistribution
          description="Current latest completed analysis per application, grouped by configured score bands."
          title="Candidate Match Distribution"
        />
      </div>
      <div className="mt-8">
        <AtsReportsLiveView />
      </div>
    </main>
  );
}
