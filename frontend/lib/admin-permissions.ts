export type AdminRoutePermissionRule = {
  prefix: string;
  permission: string;
};

export const ADMIN_NAVIGATION_LINKS = [
  { href: "/admin/dashboard", label: "Dashboard", requiredPermission: "reports.view" },
  { href: "/admin/jobs", label: "Jobs", requiredPermission: "jobs.view" },
  { href: "/admin/applications", label: "Applications", requiredPermission: "applications.view" },
  { href: "/admin/client-submissions", label: "Client Submissions", requiredPermission: "applications.view" },
  { href: "/admin/inquiries", label: "Inquiries", requiredPermission: "inquiries.view" },
  { href: "/admin/candidates", label: "Candidates", requiredPermission: "candidates.view" },
  { href: "/admin/resumes", label: "Resumes", requiredPermission: "candidates.view" },
  { href: "/admin/ats", label: "ATS", requiredPermission: "reports.view" },
  { href: "/admin/reports", label: "Reports", requiredPermission: "reports.view" },
] as const;

const ADMIN_ROUTE_RULES: AdminRoutePermissionRule[] = [
  { prefix: "/admin/ats/", permission: "applications.view" },
  { prefix: "/admin/ats", permission: "reports.view" },
  { prefix: "/admin/jobs", permission: "jobs.view" },
  { prefix: "/admin/applications", permission: "applications.view" },
  { prefix: "/admin/client-submissions", permission: "applications.view" },
  { prefix: "/admin/inquiries", permission: "inquiries.view" },
  { prefix: "/admin/candidates", permission: "candidates.view" },
  { prefix: "/admin/resumes", permission: "candidates.view" },
  { prefix: "/admin/reports", permission: "reports.view" },
  { prefix: "/admin/dashboard", permission: "reports.view" },
  { prefix: "/admin", permission: "reports.view" },
];

export function getAdminRoutePermission(pathname: string): string | null {
  if (pathname === "/admin/login") return null;
  const match = ADMIN_ROUTE_RULES.find(
    (rule) => pathname === rule.prefix || pathname.startsWith(`${rule.prefix}/`) || (rule.prefix.endsWith("/") && pathname.startsWith(rule.prefix)),
  );
  return match?.permission ?? null;
}

export function getFirstPermittedAdminRoute(
  hasPermission: (permission: string) => boolean,
): string | null {
  const match = ADMIN_NAVIGATION_LINKS.find((link) =>
    hasPermission(link.requiredPermission),
  );
  return match?.href ?? null;
}
