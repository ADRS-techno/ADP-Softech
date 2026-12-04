import { AtsSettingsLiveForm } from "@/components/super-admin/ats-settings-live-form";
import { SuperAdminPageHeader } from "@/components/super-admin/page-header";

export const instant = false;

export default function AtsSettingsPage() {
  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
      <SuperAdminPageHeader
        description="Manage the persisted ATS weights and match score thresholds."
        title="ATS Settings"
      />

      <div className="mt-8">
        <AtsSettingsLiveForm />
      </div>
    </main>
  );
}
