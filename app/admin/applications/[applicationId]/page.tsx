import { ApplicationDetailView } from "@/components/admin/application-detail-view";

export default async function ApplicationDetailPage({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = await params;
  return <ApplicationDetailView applicationId={applicationId} />;
}
