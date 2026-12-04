import { notFound } from "next/navigation";
import { EmptyState } from "@/components/ui/empty-state";

export const instant = false;

export function generateStaticParams() {
  return [{ candidateId: "__runtime_validation__" }];
}

export default async function CandidateDetailPage({ params }: { params: Promise<{ candidateId: string }> }) {
  const { candidateId } = await params;
  if (candidateId === "__runtime_validation__") notFound();

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 xl:px-8">
      <header>
        <p className="text-xs font-bold uppercase tracking-[0.16em] text-blue-700">
          Recruitment CRM <span className="mx-1 text-slate-300">/</span> Candidate profile
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
          Candidate profile unavailable
        </h1>
      </header>
      <section aria-label="Candidate profile" className="mt-6 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-7">
        <EmptyState
          description="Candidate profile and detail APIs are not available. No sample candidate information or local-only actions are shown."
          title="Candidate data unavailable"
        />
      </section>
    </main>
  );
}
