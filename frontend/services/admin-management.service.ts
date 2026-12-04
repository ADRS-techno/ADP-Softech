import { apiRequest, getStoredSession } from "@/services/api-client";
import type { ApiAuditLog, ApiReports, ApiResume, ApiRole, ApiSystemSettings, ApiWebsiteContent } from "@/types/api";

type RoleResponse = { data: ApiRole };
type RolesResponse = { data: ApiRole[] };
export const getRoles = async () => (await apiRequest<RolesResponse>("/roles")).data;
export const createRole = async (body: Pick<ApiRole, "name" | "description" | "permissions">) => (await apiRequest<RoleResponse>("/roles", { method: "POST", body })).data;
export const updateRole = async (id: string, body: Partial<Pick<ApiRole, "name" | "description" | "permissions">>) => (await apiRequest<RoleResponse>(`/roles/${id}`, { method: "PATCH", body })).data;
export const deleteRole = async (id: string) => (await apiRequest<RoleResponse>(`/roles/${id}`, { method: "DELETE" })).data;

export const getSettings = async () => (await apiRequest<{ settings: ApiSystemSettings }>("/super-admin/settings")).settings;
export const updateSettings = async (body: Partial<ApiSystemSettings>) => (await apiRequest<{ settings: ApiSystemSettings }>("/super-admin/settings", { method: "PATCH", body })).settings;

export const getWebsiteContent = async () => (await apiRequest<{ pages: ApiWebsiteContent[] }>("/website-content")).pages;
export const createWebsiteContent = async (body: Omit<ApiWebsiteContent, "_id" | "createdAt" | "updatedAt">) => (await apiRequest<{ page: ApiWebsiteContent }>("/website-content", { method: "POST", body })).page;
export const updateWebsiteContent = async (id: string, body: Partial<Omit<ApiWebsiteContent, "_id" | "createdAt" | "updatedAt">>) => (await apiRequest<{ page: ApiWebsiteContent }>(`/website-content/${id}`, { method: "PATCH", body })).page;
export const updateWebsiteContentStatus = async (id: string, status: ApiWebsiteContent["status"]) => (await apiRequest<{ page: ApiWebsiteContent }>(`/website-content/${id}/status`, { method: "PATCH", body: { status } })).page;
export const deleteWebsiteContent = async (id: string) => (await apiRequest<{ page: ApiWebsiteContent }>(`/website-content/${id}`, { method: "DELETE" })).page;

export const getAuditLogs = async (query: Record<string, string | undefined>) =>
  apiRequest<{
    logs: ApiAuditLog[];
    pagination: {
      total: number;
      page: number;
      limit: number;
      totalPages: number;
    };
  }>("/super-admin/audit-logs", { query });
export const getReports = async (query: Record<string, string | undefined>) => (await apiRequest<{ reports: ApiReports }>("/reports", { query })).reports;
export const getCandidateResumes = async (candidateId: string) => (await apiRequest<{ resumes: ApiResume[] }>(`/resumes/${candidateId}`)).resumes;
export const getResumeDownloadUrl = async (candidateId: string, resumeId: string) => (await apiRequest<{ resume: { downloadUrl: string } }>(`/resumes/${candidateId}/${resumeId}/download`)).resume.downloadUrl;
export async function uploadCandidateResume(
  candidateId: string,
  file: File,
  applicationId?: string,
): Promise<ApiResume> {
  const base = process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || "http://localhost:5000/api";
  const form = new FormData(); form.append("resume", file);
  if (applicationId) form.append("applicationId", applicationId);
  const response = await fetch(`${base}/resumes/${candidateId}/upload`, { method: "POST", credentials: "include", headers: { Authorization: `Bearer ${getStoredSession()?.token ?? ""}` }, body: form });
  const payload = await response.json().catch(() => ({}));
  if (!response.ok) throw new Error(payload.message || "Unable to upload resume.");
  return payload.resume as ApiResume;
}

export async function exportReports(query: Record<string, string | undefined>) {
  const url = new URL(`${process.env.NEXT_PUBLIC_API_URL?.replace(/\/+$/, "") || "http://localhost:5000/api"}/reports/export`);
  Object.entries(query).forEach(([key, value]) => { if (value) url.searchParams.set(key, value); });
  const response = await fetch(url, { credentials: "include", headers: { Authorization: `Bearer ${getStoredSession()?.token ?? ""}` } });
  if (!response.ok) throw new Error("Unable to export reports.");
  return response.blob();
}
