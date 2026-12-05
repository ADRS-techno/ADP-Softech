"use client";

import { Suspense, useEffect, type ReactNode } from "react";
import { usePathname, useRouter } from "next/navigation";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useAuth } from "@/hooks/use-auth";
import {
  getAdminRoutePermission,
  getFirstPermittedAdminRoute,
} from "@/lib/admin-permissions";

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
  const { isAuthenticated, isVerifying, user, hasPermission, signOut } =
    useAuth(portal);
  const loginPath = portal === "super-admin" ? "/super-admin/login" : "/admin/login";
  const isLoginRoute = pathname === loginPath;
  const hasRequiredRole =
    portal === "super-admin"
      ? user?.role === "super_admin"
      : user?.role === "recruiter";
  const requiredPermission =
    portal === "admin" ? getAdminRoutePermission(pathname) : null;
  const hasRoutePermission =
    !requiredPermission || hasPermission(requiredPermission);
  const fallbackAdminRoute =
    portal === "admin" ? getFirstPermittedAdminRoute(hasPermission) : null;

  useEffect(() => {
    if (isLoginRoute || isVerifying) return;

    if (!isAuthenticated) {
      router.replace(loginPath);
      return;
    }

    if (!hasRequiredRole) {
      router.replace(
        user?.role === "super_admin"
          ? "/super-admin/dashboard"
          : "/admin/dashboard",
      );
      return;
    }

    if (portal === "admin" && !hasRoutePermission && fallbackAdminRoute && fallbackAdminRoute !== pathname) {
      router.replace(fallbackAdminRoute);
    }
  }, [
    fallbackAdminRoute,
    hasRequiredRole,
    hasRoutePermission,
    isAuthenticated,
    isLoginRoute,
    isVerifying,
    loginPath,
    pathname,
    portal,
    router,
  ]);

  if (isLoginRoute) return <>{children}</>;

  if (isVerifying || !isAuthenticated || !hasRequiredRole) {
    return <AccessCheckFallback />;
  }

  if (portal === "admin" && !hasRoutePermission) {
    if (fallbackAdminRoute && fallbackAdminRoute !== pathname) {
      return <AccessCheckFallback />;
    }
    return <PermissionRestrictedFallback onSignOut={signOut} />;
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

function PermissionRestrictedFallback({ onSignOut }: { onSignOut: () => void }) {
  return (
    <main className="flex min-h-screen items-center justify-center bg-slate-50 px-4">
      <div className="max-w-md rounded-2xl border border-slate-200 bg-white p-6 text-center shadow-sm sm:p-8">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-amber-700">
          Access restricted
        </p>
        <h1 className="mt-2 text-2xl font-semibold text-slate-950">
          No permitted modules
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          Your role does not currently grant access to this page. Contact a
          Super Admin to update your role permissions.
        </p>
        <button
          className="mt-6 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
          onClick={onSignOut}
          type="button"
        >
          Sign out
        </button>
      </div>
    </main>
  );
}
