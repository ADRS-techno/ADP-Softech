"use client";

import { useEffect, useState } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { getAuditLogs } from "@/services/admin-management.service";
import type { ApiAuditLog } from "@/types/api";

const modules = [
  "",
  "AUTH",
  "USER",
  "ROLE",
  "CLIENT",
  "JOB",
  "CANDIDATE",
  "APPLICATION",
  "RESUME",
  "SETTINGS",
  "WEBSITE_CONTENT",
  "REPORTS",
  "ATS",
  "INQUIRY",
  "OTHER",
];
const actions = [
  "",
  "CREATE",
  "UPDATE",
  "DELETE",
  "LOGIN",
  "LOGOUT",
  "STATUS_CHANGE",
  "UPLOAD",
  "DOWNLOAD",
];
const pageSize = 20;

type AuditFilters = {
  module: string;
  action: string;
  user: string;
  startDate: string;
  endDate: string;
  page: number;
};

type AuditLogData = {
  logs: ApiAuditLog[];
  pagination: {
    total: number;
    page: number;
    limit: number;
    totalPages: number;
  };
};

const initialFilters: AuditFilters = {
  module: "",
  action: "",
  user: "",
  startDate: "",
  endDate: "",
  page: 1,
};

const filterClassName =
  "rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

export function AuditLogView() {
  const [filters, setFilters] = useState(initialFilters);
  const [data, setData] = useState<AuditLogData | null>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [refreshVersion, setRefreshVersion] = useState(0);
  const dateRangeError =
    filters.startDate &&
    filters.endDate &&
    filters.endDate < filters.startDate
      ? "End date must be on or after the start date."
      : "";

  useEffect(() => {
    let active = true;
    if (dateRangeError) {
      return () => {
        active = false;
      };
    }

    void getAuditLogs({
      module: filters.module || undefined,
      action: filters.action || undefined,
      user: filters.user.trim() || undefined,
      startDate: filters.startDate || undefined,
      endDate: filters.endDate || undefined,
      page: String(filters.page),
      limit: String(pageSize),
    })
      .then((response) => {
        if (active) setData(response);
      })
      .catch((cause: unknown) => {
        if (active) {
          setError(
            cause instanceof Error ? cause.message : "Unable to load audit logs.",
          );
        }
      })
      .finally(() => {
        if (active) setIsLoading(false);
      });

    return () => {
      active = false;
    };
  }, [dateRangeError, filters, refreshVersion]);

  function updateFilter(key: Exclude<keyof AuditFilters, "page">, value: string) {
    setIsLoading(true);
    setError("");
    setFilters((current) => ({ ...current, [key]: value, page: 1 }));
  }

  function changePage(page: number) {
    setIsLoading(true);
    setError("");
    setFilters((current) => ({ ...current, page }));
  }

  function refresh() {
    setIsLoading(true);
    setError("");
    setRefreshVersion((version) => version + 1);
  }

  const pagination = data?.pagination;

  return (
    <main className="mx-auto max-w-7xl px-5 py-8">
      <h1 className="text-3xl font-semibold">Audit Logs</h1>
      <p className="mt-2 text-sm text-slate-600">
        Read-only records from the audit-log API.
      </p>

      <section
        aria-label="Filter audit logs"
        className="mt-6 grid gap-3 rounded-xl border border-slate-200 bg-white p-5 sm:grid-cols-2 lg:grid-cols-5"
      >
        <label className="text-xs font-medium text-slate-600">
          Module
          <select
            className={`${filterClassName} mt-1 block w-full`}
            onChange={(event) =>
              updateFilter("module", event.currentTarget.value)
            }
            value={filters.module}
          >
            {modules.map((module) => (
              <option key={module || "all"} value={module}>
                {module || "All modules"}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          Action
          <select
            className={`${filterClassName} mt-1 block w-full`}
            onChange={(event) =>
              updateFilter("action", event.currentTarget.value)
            }
            value={filters.action}
          >
            {actions.map((action) => (
              <option key={action || "all"} value={action}>
                {action || "All actions"}
              </option>
            ))}
          </select>
        </label>
        <label className="text-xs font-medium text-slate-600">
          User ID
          <input
            className={`${filterClassName} mt-1 block w-full`}
            onChange={(event) => updateFilter("user", event.currentTarget.value)}
            placeholder="Search by user ID"
            value={filters.user}
          />
        </label>
        <label className="text-xs font-medium text-slate-600">
          Date from
          <input
            className={`${filterClassName} mt-1 block w-full`}
            max={filters.endDate || undefined}
            onChange={(event) =>
              updateFilter("startDate", event.currentTarget.value)
            }
            type="date"
            value={filters.startDate}
          />
        </label>
        <label className="text-xs font-medium text-slate-600">
          Date to
          <input
            className={`${filterClassName} mt-1 block w-full`}
            min={filters.startDate || undefined}
            onChange={(event) =>
              updateFilter("endDate", event.currentTarget.value)
            }
            type="date"
            value={filters.endDate}
          />
        </label>
      </section>

      {dateRangeError && (
        <p className="mt-3 text-sm text-rose-700" role="alert">
          {dateRangeError}
        </p>
      )}
      {error && (
        <div
          className="mt-4 flex items-center justify-between gap-4 rounded-lg border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900"
          role="alert"
        >
          <span>{error}</span>
          <button
            className="rounded border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold"
            onClick={refresh}
            type="button"
          >
            Retry
          </button>
        </div>
      )}

      {isLoading && !dateRangeError ? (
        <div className="mt-6">
          <LoadingSpinner label="Loading audit logs..." />
        </div>
      ) : (
        <>
          <div className="mt-6 overflow-x-auto rounded-xl border border-slate-200 bg-white">
            <table className="w-full min-w-[720px] text-sm">
              <thead>
                <tr className="bg-slate-50 text-left text-slate-600">
                  <th className="p-3">When</th>
                  <th className="p-3">User</th>
                  <th className="p-3">Action</th>
                  <th className="p-3">Module</th>
                  <th className="p-3">Description</th>
                </tr>
              </thead>
              <tbody>
                {data?.logs.map((log) => (
                  <tr className="border-t border-slate-100" key={log._id}>
                    <td className="whitespace-nowrap p-3">
                      {new Date(log.createdAt).toLocaleString()}
                    </td>
                    <td className="p-3">
                      {log.userName ?? log.userEmail ?? "System"}
                    </td>
                    <td className="p-3">{log.action}</td>
                    <td className="p-3">{log.module}</td>
                    <td className="p-3">{log.description}</td>
                  </tr>
                ))}
                {!data?.logs.length && (
                  <tr>
                    <td
                      className="p-8 text-center text-slate-500"
                      colSpan={5}
                    >
                      No audit logs match these filters.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>

          <div className="mt-4 flex flex-wrap items-center gap-3">
            <button
              className="rounded border border-slate-300 px-3 py-2 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!pagination || pagination.page <= 1}
              onClick={() =>
                changePage(Math.max(1, filters.page - 1))
              }
              type="button"
            >
              Previous
            </button>
            <span className="py-2 text-sm text-slate-600" aria-live="polite">
              Page {pagination?.page ?? 1} of {pagination?.totalPages ?? 1} (
              {pagination?.total ?? 0} logs)
            </span>
            <button
              className="rounded border border-slate-300 px-3 py-2 disabled:cursor-not-allowed disabled:opacity-50"
              disabled={!pagination || pagination.page >= pagination.totalPages}
              onClick={() =>
                changePage(filters.page + 1)
              }
              type="button"
            >
              Next
            </button>
            <button
              className="rounded border border-slate-300 px-3 py-2"
              onClick={refresh}
              type="button"
            >
              Refresh
            </button>
          </div>
        </>
      )}
    </main>
  );
}
