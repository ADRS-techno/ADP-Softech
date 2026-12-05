"use client";

import { type FormEvent, useCallback, useState } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAsyncData } from "@/hooks/use-async-data";
import { useAuth } from "@/hooks/use-auth";
import {
  createRole,
  deleteRole,
  getRoles,
  updateRole,
} from "@/services/admin-management.service";
import type { ApiRole } from "@/types/api";

type PermissionDefinition = {
  key: string;
  label: string;
  description: string;
};

type PermissionGroup = {
  title: string;
  description: string;
  permissions: PermissionDefinition[];
};

const permissionGroups: PermissionGroup[] = [
  {
    title: "User management",
    description: "Manage platform user accounts.",
    permissions: [
      { key: "users.view", label: "View users", description: "See user accounts and details." },
      { key: "users.create", label: "Create users", description: "Add new user accounts." },
      { key: "users.edit", label: "Edit users", description: "Update user account details." },
      { key: "users.deactivate", label: "Change user status", description: "Activate or deactivate accounts." },
    ],
  },
  {
    title: "Job management",
    description: "Control recruitment job records.",
    permissions: [
      { key: "jobs.view", label: "View jobs", description: "See job listings and details." },
      { key: "jobs.create", label: "Create jobs", description: "Add new jobs." },
      { key: "jobs.edit", label: "Edit jobs", description: "Update job details." },
      { key: "jobs.delete", label: "Delete jobs", description: "Remove jobs." },
    ],
  },
  {
    title: "Candidate management",
    description: "Work with candidate profiles.",
    permissions: [
      { key: "candidates.view", label: "View candidates", description: "See candidate profiles." },
      { key: "candidates.create", label: "Create candidates", description: "Add candidate profiles." },
      { key: "candidates.edit", label: "Edit candidates", description: "Update candidate profiles." },
    ],
  },
  {
    title: "Application management",
    description: "Review and update candidate applications.",
    permissions: [
      { key: "applications.view", label: "View applications", description: "See application records." },
      { key: "applications.edit", label: "Edit applications", description: "Update application details." },
      { key: "applications.change_status", label: "Change application status", description: "Move applications through recruitment stages." },
    ],
  },
  {
    title: "Inquiry management",
    description: "Review employer and contact submissions.",
    permissions: [
      { key: "inquiries.view", label: "View inquiries", description: "Review public employer and contact inquiries." },
      { key: "inquiries.edit", label: "Update inquiry status", description: "Change the status of employer and contact inquiries." },
    ],
  },
  {
    title: "Reports",
    description: "Access recruitment reporting tools.",
    permissions: [
      { key: "reports.view", label: "View reports", description: "Open recruitment reports." },
      { key: "reports.export", label: "Export reports", description: "Download report data." },
    ],
  },
  {
    title: "Platform administration",
    description: "Manage settings, website content, audit history, and access.",
    permissions: [
      { key: "settings.manage", label: "Manage settings", description: "Change platform settings." },
      { key: "website_content.manage", label: "Manage website content", description: "Edit and publish website content." },
      { key: "audit_logs.view", label: "View audit history", description: "Review recorded platform activity." },
      { key: "roles.manage", label: "Manage roles", description: "Create and maintain role permissions." },
    ],
  },
];

const allPermissions = permissionGroups.flatMap((group) => group.permissions);
const emptyRole = { name: "", description: "", permissions: [] as string[] };

function getPermissionLabel(permission: string) {
  const definition = allPermissions.find((item) => item.key === permission);
  if (definition) return definition.label;

  return permission
    .replace(/[._]/g, " ")
    .replace(/\b\w/g, (letter) => letter.toUpperCase());
}

function RolePermissions({ permissions }: { permissions: string[] }) {
  const unknownPermissions = permissions.filter(
    (permission) => !allPermissions.some((item) => item.key === permission),
  );

  return (
    <details className="mt-5 border-t border-slate-100 pt-4">
      <summary className="cursor-pointer text-sm font-semibold text-blue-800 hover:text-blue-900">
        View permissions ({permissions.length})
      </summary>
      <div className="mt-4 space-y-4">
        {permissionGroups.map((group) => {
          const granted = group.permissions.filter((permission) =>
            permissions.includes(permission.key),
          );
          if (granted.length === 0) return null;

          return (
            <section key={group.title}>
              <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
                {group.title}
              </h4>
              <ul className="mt-2 flex flex-wrap gap-2">
                {granted.map((permission) => (
                  <li
                    className="rounded-full bg-blue-50 px-3 py-1 text-xs font-medium text-blue-800"
                    key={permission.key}
                  >
                    {permission.label}
                  </li>
                ))}
              </ul>
            </section>
          );
        })}
        {unknownPermissions.length > 0 && (
          <section>
            <h4 className="text-xs font-semibold uppercase tracking-wide text-slate-500">
              Other permissions
            </h4>
            <ul className="mt-2 flex flex-wrap gap-2">
              {unknownPermissions.map((permission) => (
                <li
                  className="rounded-full bg-slate-100 px-3 py-1 text-xs font-medium text-slate-700"
                  key={permission}
                >
                  {getPermissionLabel(permission)}
                </li>
              ))}
            </ul>
          </section>
        )}
        {permissions.length === 0 && (
          <p className="text-sm text-slate-500">No permissions assigned.</p>
        )}
      </div>
    </details>
  );
}

export function RolesManagementView() {
  const { isAuthenticated, isVerifying, user } = useAuth("super-admin");
  const canManageRoles =
    !isVerifying && isAuthenticated && user?.role === "super_admin";
  const fetchRoles = useCallback(() => getRoles(), []);
  const {
    data: roles,
    isLoading,
    error,
    refetch,
  } = useAsyncData<ApiRole[]>(fetchRoles, canManageRoles);
  const [editing, setEditing] = useState<ApiRole | null>(null);
  const [form, setForm] = useState(emptyRole);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [feedback, setFeedback] = useState<{
    message: string;
    tone: "success" | "error";
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [deletingRoleId, setDeletingRoleId] = useState<string | null>(null);

  function togglePermission(permission: string) {
    setForm((current) => ({
      ...current,
      permissions: current.permissions.includes(permission)
        ? current.permissions.filter((item) => item !== permission)
        : [...current.permissions, permission],
    }));
  }

  function openForm(role?: ApiRole) {
    setEditing(role ?? null);
    setForm(
      role
        ? {
            name: role.name,
            description: role.description,
            permissions: role.permissions,
          }
        : emptyRole,
    );
    setIsFormOpen(true);
    setFeedback(null);
  }

  function closeForm() {
    setIsFormOpen(false);
    setEditing(null);
    setForm(emptyRole);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      if (editing) {
        await updateRole(editing._id, form);
      } else {
        await createRole(form);
      }
      closeForm();
      setFeedback({
        message: editing ? "Role changes saved." : "Role created.",
        tone: "success",
      });
      await refetch();
    } catch (cause) {
      setFeedback({
        message:
          cause instanceof Error ? cause.message : "Unable to save this role.",
        tone: "error",
      });
    } finally {
      setBusy(false);
    }
  }

  async function remove(role: ApiRole) {
    if (!confirm(`Delete the "${role.name}" role?`)) return;
    setDeletingRoleId(role._id);
    setFeedback(null);
    try {
      await deleteRole(role._id);
      setFeedback({ message: `${role.name} was deleted.`, tone: "success" });
      await refetch();
    } catch (cause) {
      setFeedback({
        message:
          cause instanceof Error ? cause.message : "Unable to delete this role.",
        tone: "error",
      });
    } finally {
      setDeletingRoleId(null);
    }
  }

  const roleList = roles ?? [];
  const customRoleCount = roleList.filter((role) => !role.isSystemRole).length;
  const availablePermissionCount = allPermissions.length;

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
      <header className="flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
        <div>
          <p className="text-sm font-semibold uppercase tracking-[0.16em] text-blue-700">
            Access control
          </p>
          <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
            Roles &amp; permissions
          </h1>
          <p className="mt-3 max-w-2xl text-slate-600">
            Define what each role can view and manage across the platform.
          </p>
        </div>
        <button
          className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white shadow-sm transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
          disabled={!canManageRoles}
          onClick={() => openForm()}
          type="button"
        >
          Create role
        </button>
      </header>

      {isVerifying ? (
        <div
          className="mt-6 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900"
          role="status"
        >
          Checking your Super Admin session...
        </div>
      ) : !canManageRoles ? (
        <div
          className="mt-6 rounded-xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900"
          role="status"
        >
          Sign in with a Super Admin account to view and manage roles.
        </div>
      ) : null}

      {feedback && (
        <div
          className={`mt-6 rounded-xl border p-4 text-sm ${
            feedback.tone === "success"
              ? "border-emerald-200 bg-emerald-50 text-emerald-800"
              : "border-rose-200 bg-rose-50 text-rose-800"
          }`}
          role={feedback.tone === "error" ? "alert" : "status"}
        >
          {feedback.message}
        </div>
      )}

      {canManageRoles && !error && (
        <section
          aria-label="Role and permission summary"
          className="mt-8 grid gap-4 sm:grid-cols-3"
        >
          {[
            { label: "Total roles", value: roleList.length },
            { label: "Custom roles", value: customRoleCount },
            { label: "Available permissions", value: availablePermissionCount },
          ].map((item) => (
            <div
              className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
              key={item.label}
            >
              <p className="text-sm font-medium text-slate-500">{item.label}</p>
              <p className="mt-2 text-3xl font-semibold tracking-tight text-slate-950">
                {item.value}
              </p>
            </div>
          ))}
        </section>
      )}

      {isFormOpen && (
        <section className="mt-8 rounded-2xl border border-blue-100 bg-white p-5 shadow-sm sm:p-7">
          <div className="mb-6 flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
            <div>
              <h2 className="text-xl font-semibold text-slate-950">
                {editing ? "Edit role" : "Create a role"}
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Choose a name and select the access this role needs.
              </p>
            </div>
            <StatusBadge
              label={`${form.permissions.length} of ${availablePermissionCount} permissions selected`}
              tone="info"
            />
          </div>

          <form className="space-y-6" onSubmit={save}>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="text-sm font-medium text-slate-700">
                Role name
                <input
                  autoComplete="off"
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  maxLength={50}
                  minLength={2}
                  onChange={(event) =>
                    setForm({ ...form, name: event.currentTarget.value })
                  }
                  placeholder="For example, Hiring Manager"
                  required
                  value={form.name}
                />
              </label>
              <label className="text-sm font-medium text-slate-700">
                Description
                <input
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                  maxLength={200}
                  onChange={(event) =>
                    setForm({ ...form, description: event.currentTarget.value })
                  }
                  placeholder="What this role is responsible for"
                  value={form.description}
                />
              </label>
            </div>

            <fieldset>
              <legend className="text-base font-semibold text-slate-950">
                Permissions
              </legend>
              <p className="mt-1 text-sm text-slate-500">
                Select the actions this role is allowed to perform.
              </p>
              <div className="mt-4 grid gap-4 lg:grid-cols-2">
                {permissionGroups.map((group) => (
                  <section
                    className="rounded-xl border border-slate-200 bg-slate-50/70 p-4"
                    key={group.title}
                  >
                    <h3 className="font-semibold text-slate-900">
                      {group.title}
                    </h3>
                    <p className="mt-1 text-xs text-slate-500">
                      {group.description}
                    </p>
                    <div className="mt-4 space-y-3">
                      {group.permissions.map((permission) => (
                        <label
                          className="flex cursor-pointer items-start gap-3 rounded-lg bg-white p-3 ring-1 ring-slate-200 transition hover:ring-blue-300"
                          key={permission.key}
                        >
                          <input
                            checked={form.permissions.includes(permission.key)}
                            className="mt-0.5 size-4 rounded border-slate-300 text-blue-700 focus:ring-blue-600"
                            onChange={() => togglePermission(permission.key)}
                            type="checkbox"
                          />
                          <span>
                            <span className="block text-sm font-medium text-slate-900">
                              {permission.label}
                            </span>
                            <span className="mt-0.5 block text-xs text-slate-500">
                              {permission.description}
                            </span>
                          </span>
                        </label>
                      ))}
                    </div>
                  </section>
                ))}
              </div>
            </fieldset>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-end">
              <button
                className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                onClick={closeForm}
                type="button"
              >
                Cancel
              </button>
              <button
                className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={busy || !canManageRoles}
                type="submit"
              >
                {busy
                  ? "Saving..."
                  : editing
                    ? "Save changes"
                    : "Create role"}
              </button>
            </div>
          </form>
        </section>
      )}

      <section className="mt-8">
        <div className="mb-4">
          <h2 className="text-xl font-semibold text-slate-950">Platform roles</h2>
          <p className="mt-1 text-sm text-slate-600">
            Built-in roles are read-only. Custom roles can be edited or removed.
          </p>
        </div>

        {isVerifying ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            Checking your Super Admin session...
          </div>
        ) : !canManageRoles ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-6 text-sm text-slate-600">
            Sign in with a Super Admin account to load platform roles.
          </div>
        ) : isLoading ? (
          <div className="rounded-2xl border border-slate-200 bg-white p-8">
            <LoadingSpinner label="Loading roles..." />
          </div>
        ) : error ? (
          <div
            className="rounded-xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800"
            role="alert"
          >
            <p>{error}</p>
            <button
              className="mt-3 rounded-lg border border-rose-300 bg-white px-3 py-2 text-sm font-semibold text-rose-800 hover:bg-rose-100"
              onClick={() => void refetch()}
              type="button"
            >
              Try again
            </button>
          </div>
        ) : roleList.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-12 text-center">
            <h3 className="font-semibold text-slate-900">No roles yet</h3>
            <p className="mt-1 text-sm text-slate-500">
              Create a role to define access for your team.
            </p>
            <button
              className="mt-5 rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-blue-800"
              onClick={() => openForm()}
              type="button"
            >
              Create your first role
            </button>
          </div>
        ) : (
          <div className="grid gap-4 xl:grid-cols-2">
            {roleList.map((role) => (
              <article
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6"
                key={role._id}
              >
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-start">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold text-slate-950">
                        {role.name}
                      </h3>
                      <StatusBadge
                        label={role.isSystemRole ? "Built-in" : "Custom"}
                        tone={role.isSystemRole ? "neutral" : "success"}
                      />
                    </div>
                    <p className="mt-2 text-sm text-slate-600">
                      {role.description || "No description provided."}
                    </p>
                    <p className="mt-3 text-xs font-medium text-slate-500">
                      {role.permissions.length}{" "}
                      {role.permissions.length === 1
                        ? "permission"
                        : "permissions"}{" "}
                      assigned
                    </p>
                  </div>
                  {!role.isSystemRole && (
                    <div className="flex shrink-0 gap-2">
                      <button
                        className="rounded-lg border border-slate-300 px-3 py-2 text-sm font-semibold text-slate-700 transition hover:bg-slate-50"
                        disabled={!canManageRoles || deletingRoleId === role._id}
                        onClick={() => openForm(role)}
                        type="button"
                      >
                        Edit
                      </button>
                      <button
                        className="rounded-lg border border-rose-200 px-3 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50 disabled:cursor-not-allowed disabled:opacity-50"
                        disabled={
                          !canManageRoles || deletingRoleId === role._id
                        }
                        onClick={() => void remove(role)}
                        type="button"
                      >
                        {deletingRoleId === role._id ? "Removing..." : "Delete"}
                      </button>
                    </div>
                  )}
                </div>
                {role.isSystemRole && (
                  <p className="mt-4 rounded-lg bg-slate-50 px-3 py-2 text-xs text-slate-600">
                    This built-in role is protected and cannot be changed here.
                  </p>
                )}
                <RolePermissions permissions={role.permissions} />
              </article>
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
