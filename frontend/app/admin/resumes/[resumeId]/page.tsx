import { redirect } from "next/navigation";
import { ResumePreviewView } from "@/components/admin/resume-preview-view";

type ResumeDetailPageProps = {
  params: Promise<{ resumeId: string }>;
  searchParams: Promise<{
    candidateId?: string;
    applicationId?: string;
  }>;
};

export const instant = false;

export default async function ResumeDetailPage({
  params,
  searchParams,
}: ResumeDetailPageProps) {
  const [{ resumeId }, query] = await Promise.all([params, searchParams]);
  if (!query.candidateId) redirect("/admin/resumes");
  return (
    <ResumePreviewView
      applicationId={query.applicationId}
      candidateId={query.candidateId}
      resumeId={resumeId}
    />
  );
}
