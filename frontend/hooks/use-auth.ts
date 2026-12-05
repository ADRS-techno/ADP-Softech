"use client";

import { useCallback, useEffect, useSyncExternalStore } from "react";
import { useRouter } from "next/navigation";
import {
  clearSession,
  getServerSessionState,
  getSessionState,
  refreshSession,
  subscribeToSession,
} from "@/services/session-store";

export function useAuth(portal: "admin" | "super-admin" = "admin") {
  const router = useRouter();
  const { user, isVerifying } = useSyncExternalStore(
    subscribeToSession,
    getSessionState,
    getServerSessionState,
  );

  useEffect(() => {
    void refreshSession();
  }, []);

  const signOut = useCallback(async () => {
    await clearSession();
    router.push(portal === "super-admin" ? "/super-admin/login" : "/admin/login");
  }, [portal, router]);

  const permissions = user?.permissions ?? [];
  const hasPermission = useCallback(
    (permission: string) => {
      if (!user) return false;
      if (user.role === "super_admin") return true;
      return (user.permissions ?? []).includes(permission);
    },
    [user],
  );

  return {
    user,
    permissions,
    hasPermission,
    isAuthenticated: Boolean(user),
    isVerifying,
    signOut,
  };
}
