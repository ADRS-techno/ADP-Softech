import { Suspense } from "react";
import { CareerDetailsClient } from "@/components/public/career-details-client";
import { LoadingSpinner } from "@/components/ui/loading-spinner";

export const instant = false;

type CareerDetailsPageProps = {
  params: Promise<{ jobId: string }>;
};

export default async function CareerDetailsPage({
  params,
}: CareerDetailsPageProps) {
  const { jobId } = await params;

  return (
    <Suspense
      fallback={
        <main className="flex min-h-96 items-center justify-center bg-[#F1F8FB]">
          <LoadingSpinner label="Loading career opportunity..." />
        </main>
      }
    >
      <CareerDetailsClient jobId={jobId} />
    </Suspense>
  );
}
