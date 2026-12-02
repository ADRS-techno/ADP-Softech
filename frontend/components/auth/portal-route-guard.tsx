"use client";

import { Suspense, useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useAuth } from "@/hooks/use-auth";
import { isAdminPreviewEnabled } from "@/services/api-client";

type Portal = "admin" | "super-admin";

type PortalRouteGuardProps = {
  children: ReactNode;
  portal: Portal;
};

export function PortalRouteGuard({ children, portal }: PortalRouteGuardProps) {
  return (
    <Suspense fallback={<AccessCheckFallback />}>
      <PortalRouteGuardContent portal={portal}>{children}</PortalRouteGuardContent>
    </Suspense>
  );
}

function PortalRouteGuardContent({ children, portal }: PortalRouteGuardProps) {
  const pathname = usePathname();
  const router = useRouter();
  const { isAuthenticated, isVerifying, user } = useAuth(portal);
  const isPreview = isAdminPreviewEnabled();
  const loginPath = portal === "super-admin" ? "/super-admin/login" : "/admin/login";
  const isLoginRoute = pathname === loginPath;
  const hasRequiredRole =
    isPreview || portal !== "super-admin" || user?.role === "super_admin";

  useEffect(() => {
    if (isPreview || isLoginRoute || isVerifying) return;

    if (!isAuthenticated) {
      router.replace(loginPath);
      return;
    }

    if (!hasRequiredRole) {
      router.replace("/admin/dashboard");
    }
  }, [hasRequiredRole, isAuthenticated, isLoginRoute, isPreview, isVerifying, loginPath, router]);

  if (isLoginRoute) return <>{children}</>;

  if (!isPreview && (isVerifying || !isAuthenticated || !hasRequiredRole)) {
    return <AccessCheckFallback />;
  }

  return <>{children}</>;
}

function AccessCheckFallback() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-white">
      <LoadingSpinner label="Checking access..." />
    </div>
  );
}
