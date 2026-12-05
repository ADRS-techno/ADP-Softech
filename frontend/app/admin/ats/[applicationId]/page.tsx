import { AtsReportLiveDetailView } from "@/components/admin/ats-report-live-detail-view";

export const instant = false;

export default async function AtsDetailPage({ params }: { params: Promise<{ applicationId: string }> }) {
  const { applicationId } = await params;
  return <AtsReportLiveDetailView applicationId={applicationId} />;
}
