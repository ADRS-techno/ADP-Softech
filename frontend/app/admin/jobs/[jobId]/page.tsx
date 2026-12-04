import { JobDetailView } from "@/components/admin/job-detail-view";

export const instant = false;

export default async function AdminJobDetailPage({
  params,
}: {
  params: Promise<{ jobId: string }>;
}) {
  const { jobId } = await params;
  return <JobDetailView jobId={jobId} />;
}
