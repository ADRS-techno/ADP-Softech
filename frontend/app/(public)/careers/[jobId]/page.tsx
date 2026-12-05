import { CareerDetailsView } from "@/components/public/career-details-view";

type CareerDetailsPageProps = {
  params: Promise<{ jobId: string }>;
};

export default function CareerDetailsPage({
  params,
}: CareerDetailsPageProps) {
  return <CareerDetailsPageContent params={params} />;
}

async function CareerDetailsPageContent({ params }: CareerDetailsPageProps) {
  const { jobId } = await params;
  return <CareerDetailsView jobId={jobId} />;
}
