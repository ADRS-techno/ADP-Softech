import type { ReactNode } from "react";
import { PortalRouteGuard } from "@/components/auth/portal-route-guard";
import { AdminPanelLayout } from "@/components/layouts/admin-panel-layout";
import { ToastProvider } from "@/components/ui/toast";
import { ADMIN_NAVIGATION_LINKS } from "@/lib/admin-permissions";

export default function AdminLayout({ children }: { children: ReactNode }) {
  return (
    <ToastProvider>
      <PortalRouteGuard portal="admin">
        <AdminPanelLayout
          navigation={ADMIN_NAVIGATION_LINKS}
          panelName="Recruitment Admin"
        >
          {children}
        </AdminPanelLayout>
      </PortalRouteGuard>
    </ToastProvider>
  );
}
