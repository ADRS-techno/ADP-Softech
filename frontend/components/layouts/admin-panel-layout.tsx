"use client";

import { Suspense, useMemo, type ReactNode } from "react";
import { usePathname } from "next/navigation";
import { Sidebar } from "@/components/ui/sidebar";
import type { NavigationLink } from "@/components/ui/navigation-link";
import { TopNavbar } from "@/components/ui/top-navbar";
import { useAuth } from "@/hooks/use-auth";

type AdminPanelLayoutProps = {
  children: ReactNode;
  navigation: readonly NavigationLink[];
  panelName: string;
};

export function AdminPanelLayout({
  children,
  navigation,
  panelName,
}: AdminPanelLayoutProps) {
  return (
    <Suspense fallback={<div className="admin-theme min-h-screen bg-white" />}>
      <AdminPanelContent navigation={navigation} panelName={panelName}>
        {children}
      </AdminPanelContent>
    </Suspense>
  );
}

function AdminPanelContent({
  children,
  navigation,
  panelName,
}: AdminPanelLayoutProps) {
  const pathname = usePathname();
  const isLoginRoute = pathname === "/admin/login" || pathname === "/super-admin/login";
  const portal = panelName === "Super Admin" ? "super-admin" : "admin";
  const { hasPermission, isVerifying, user } = useAuth(portal);

  const visibleNavigation = useMemo(() => {
    if (portal === "super-admin" || !user || user.role === "super_admin") {
      return navigation;
    }
    if (isVerifying) {
      return navigation.filter((item) => !item.requiredPermission);
    }
    return navigation.filter(
      (item) => !item.requiredPermission || hasPermission(item.requiredPermission),
    );
  }, [hasPermission, isVerifying, navigation, portal, user]);

  if (isLoginRoute) {
    return <div className="admin-theme min-h-screen bg-white">{children}</div>;
  }

  return (
    <div className="admin-theme min-h-screen bg-white lg:flex">
      <Sidebar
        brandHref={panelName === "Super Admin" ? "/super-admin/dashboard" : "/admin/dashboard"}
        links={visibleNavigation}
        panelName={panelName}
      />
      {/* Main content — full width on mobile, fills remaining width on lg+ */}
      <div className="flex min-w-0 flex-1 flex-col overflow-x-hidden">
        <TopNavbar panelName={panelName} />
        <div className="min-w-0 flex-1">{children}</div>
      </div>
    </div>
  );
}
