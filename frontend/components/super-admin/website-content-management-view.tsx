"use client";

import Link from "next/link";
import { type FormEvent, useCallback, useState } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAsyncData } from "@/hooks/use-async-data";
import { useAuth } from "@/hooks/use-auth";
import {
  createWebsiteContent,
  deleteWebsiteContent,
  getWebsiteContent,
  updateWebsiteContent,
  updateWebsiteContentStatus,
} from "@/services/admin-management.service";
import type { ApiWebsiteContent } from "@/types/api";

type WebsiteContentForm = Omit<
  ApiWebsiteContent,
  "_id" | "createdAt" | "updatedAt"
>;

const blank: WebsiteContentForm = {
  pageName: "",
  slug: "",
  title: "",
  content: "",
  metaTitle: "",
  metaDescription: "",
  status: "draft",
};

export function WebsiteContentManagementView() {
  const { isAuthenticated, isVerifying, user } = useAuth("super-admin");
  const canManageContent =
    !isVerifying && isAuthenticated && user?.role === "super_admin";
  const fetchPages = useCallback(() => getWebsiteContent(), []);
  const {
    data: pages,
    isLoading,
    error,
    refetch,
  } = useAsyncData<ApiWebsiteContent[]>(fetchPages, canManageContent);
  const [editing, setEditing] = useState<ApiWebsiteContent | null>(null);
  const [form, setForm] = useState(blank);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  function begin(page?: ApiWebsiteContent) {
    setEditing(page ?? null);
    setForm(
      page
        ? {
            pageName: page.pageName,
            slug: page.slug,
            title: page.title,
            content: page.content,
            metaTitle: page.metaTitle ?? "",
            metaDescription: page.metaDescription ?? "",
            status: page.status,
          }
        : blank,
    );
    setFeedback(null);
  }

  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setFeedback(null);
    try {
      if (editing) {
        await updateWebsiteContent(editing._id, form);
      } else {
        await createWebsiteContent(form);
      }
      begin();
      setFeedback("Website content saved.");
      await refetch();
    } catch (cause) {
      setFeedback(
        cause instanceof Error ? cause.message : "Unable to save content.",
      );
    } finally {
      setBusy(false);
    }
  }

  async function changeStatus(
    page: ApiWebsiteContent,
    status: ApiWebsiteContent["status"],
  ) {
    setFeedback(null);
    try {
      await updateWebsiteContentStatus(page._id, status);
      await refetch();
      setFeedback(`${page.pageName} status updated.`);
    } catch (cause) {
      setFeedback(
        cause instanceof Error ? cause.message : "Unable to update status.",
      );
    }
  }

  async function remove(page: ApiWebsiteContent) {
    if (!confirm(`Delete "${page.pageName}"?`)) return;
    setFeedback(null);
    try {
      await deleteWebsiteContent(page._id);
      await refetch();
      setFeedback(`${page.pageName} deleted.`);
    } catch (cause) {
      setFeedback(
        cause instanceof Error ? cause.message : "Unable to delete content.",
      );
    }
  }

  return (
    <main className="mx-auto max-w-7xl px-5 py-8 sm:px-8 sm:py-10">
      <header>
        <p className="text-sm font-semibold uppercase tracking-[0.16em] text-blue-700">
          Platform administration
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-tight text-slate-950 sm:text-4xl">
          Website content
        </h1>
        <p className="mt-3 max-w-2xl text-slate-600">
          Manage page copy, search metadata, and publication status.
        </p>
      </header>

      {isVerifying ? (
        <div
          className="mt-8 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900"
          role="status"
        >
          Checking your Super Admin session...
        </div>
      ) : !canManageContent ? (
        <div className="mt-8 rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <h2 className="font-semibold text-amber-950">
            Super Admin sign-in required
          </h2>
          <p className="mt-1 text-sm text-amber-900">
            Sign in with a Super Admin account to load and manage website
            content.
          </p>
          <Link
            className="mt-4 inline-flex rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800"
            href="/super-admin/login"
          >
            Go to Super Admin sign in
          </Link>
        </div>
      ) : (
        <>
          {feedback && (
            <div
              className="mt-6 rounded-xl border border-blue-200 bg-blue-50 p-4 text-sm text-blue-900"
              role="status"
            >
              {feedback}
            </div>
          )}

          {error && (
            <div
              className="mt-6 flex flex-col justify-between gap-3 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-900 sm:flex-row sm:items-center"
              role="alert"
            >
              <span>{error}</span>
              <button
                className="shrink-0 rounded-lg border border-rose-300 bg-white px-3 py-2 text-xs font-semibold text-rose-800 hover:bg-rose-100"
                onClick={() => void refetch()}
                type="button"
              >
                Try again
              </button>
            </div>
          )}

          <form
            className="mt-8 grid gap-5 rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:grid-cols-2 sm:p-7"
            onSubmit={save}
          >
            <div className="sm:col-span-2">
              <h2 className="text-lg font-semibold text-slate-950">
                {editing ? "Edit page" : "Create a page"}
              </h2>
              <p className="mt-1 text-sm text-slate-500">
                Add the page information and content shown on the website.
              </p>
            </div>

            <label className="text-sm font-medium text-slate-700">
              Page name
              <input
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                maxLength={100}
                onChange={(event) =>
                  setForm({ ...form, pageName: event.currentTarget.value })
                }
                placeholder="About us"
                required
                value={form.pageName}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Page address
              <div className="mt-1.5 flex overflow-hidden rounded-lg border border-slate-300 focus-within:border-blue-600 focus-within:ring-2 focus-within:ring-blue-100">
                <span className="flex items-center border-r border-slate-200 bg-slate-50 px-3 text-sm text-slate-500">
                  /
                </span>
                <input
                  className="min-w-0 flex-1 px-3 py-2.5 text-sm text-slate-900 outline-none"
                  maxLength={120}
                  onChange={(event) =>
                    setForm({ ...form, slug: event.currentTarget.value })
                  }
                  placeholder="about-us"
                  required
                  value={form.slug}
                />
              </div>
            </label>

            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              Page title
              <input
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                maxLength={160}
                onChange={(event) =>
                  setForm({ ...form, title: event.currentTarget.value })
                }
                placeholder="A clear title for this page"
                required
                value={form.title}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Search title
              <input
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                maxLength={160}
                onChange={(event) =>
                  setForm({ ...form, metaTitle: event.currentTarget.value })
                }
                placeholder="Optional search result title"
                value={form.metaTitle}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Search description
              <input
                className="mt-1.5 block w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                maxLength={320}
                onChange={(event) =>
                  setForm({
                    ...form,
                    metaDescription: event.currentTarget.value,
                  })
                }
                placeholder="Short description for search engines"
                value={form.metaDescription}
              />
            </label>

            <label className="text-sm font-medium text-slate-700 sm:col-span-2">
              Page content
              <textarea
                className="mt-1.5 block min-h-40 w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                onChange={(event) =>
                  setForm({ ...form, content: event.currentTarget.value })
                }
                placeholder="Write the content for this page"
                required
                value={form.content}
              />
            </label>

            <label className="text-sm font-medium text-slate-700">
              Publication status
              <select
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100"
                onChange={(event) =>
                  setForm({
                    ...form,
                    status: event.currentTarget
                      .value as ApiWebsiteContent["status"],
                  })
                }
                value={form.status}
              >
                <option value="draft">Draft</option>
                <option value="published">Published</option>
                <option value="archived">Archived</option>
              </select>
            </label>

            <div className="flex flex-col-reverse gap-3 self-end sm:flex-row sm:justify-end">
              {editing && (
                <button
                  className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50"
                  onClick={() => begin()}
                  type="button"
                >
                  Cancel
                </button>
              )}
              <button
                className="rounded-lg bg-blue-700 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-blue-800 disabled:cursor-not-allowed disabled:opacity-50"
                disabled={busy}
                type="submit"
              >
                {busy
                  ? "Saving..."
                  : editing
                    ? "Save changes"
                    : "Create page"}
              </button>
            </div>
          </form>

          <section className="mt-8">
            <div className="mb-4">
              <h2 className="text-xl font-semibold text-slate-950">
                Managed pages
              </h2>
              <p className="mt-1 text-sm text-slate-600">
                Review, edit, publish, or archive website pages.
              </p>
            </div>

            {isLoading ? (
              <div className="rounded-2xl border border-slate-200 bg-white p-8">
                <LoadingSpinner label="Loading website content..." />
              </div>
            ) : error ? null : pages?.length ? (
              <div className="grid gap-4 lg:grid-cols-2">
                {pages.map((page) => (
                  <article
                    className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm"
                    key={page._id}
                  >
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-start">
                      <div>
                        <h3 className="font-semibold text-slate-950">
                          {page.pageName}
                        </h3>
                        <p className="mt-1 text-sm text-slate-600">
                          {page.title}
                        </p>
                        <p className="mt-2 text-xs text-slate-500">
                          /{page.slug}
                        </p>
                      </div>
                      <StatusBadge
                        label={
                          page.status.charAt(0).toUpperCase() +
                          page.status.slice(1)
                        }
                        tone={
                          page.status === "published"
                            ? "success"
                            : page.status === "draft"
                              ? "warning"
                              : "neutral"
                        }
                      />
                    </div>

                    <div className="mt-5 flex flex-wrap items-center gap-2 border-t border-slate-100 pt-4">
                      <label className="sr-only" htmlFor={`status-${page._id}`}>
                        Publication status for {page.pageName}
                      </label>
                      <select
                        className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-700"
                        id={`status-${page._id}`}
                        onChange={(event) =>
                          void changeStatus(
                            page,
                            event.currentTarget
                              .value as ApiWebsiteContent["status"],
                          )
                        }
                        value={page.status}
                      >
                        <option value="draft">Draft</option>
                        <option value="published">Published</option>
                        <option value="archived">Archived</option>
                      </select>
                      <button
                        className="rounded-lg px-3 py-2 text-sm font-semibold text-blue-700 transition hover:bg-blue-50"
                        onClick={() => begin(page)}
                        type="button"
                      >
                        Edit page
                      </button>
                      <button
                        className="rounded-lg px-3 py-2 text-sm font-semibold text-rose-700 transition hover:bg-rose-50"
                        onClick={() => void remove(page)}
                        type="button"
                      >
                        Delete page
                      </button>
                    </div>
                  </article>
                ))}
              </div>
            ) : (
              <div className="rounded-2xl border border-dashed border-slate-300 bg-white px-6 py-10 text-center">
                <h3 className="font-semibold text-slate-900">
                  No website pages yet
                </h3>
                <p className="mt-1 text-sm text-slate-500">
                  Create a page using the form above.
                </p>
              </div>
            )}
          </section>
        </>
      )}
    </main>
  );
}
