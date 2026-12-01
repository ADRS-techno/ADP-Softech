"use client";

import Link from "next/link";
import { type FormEvent, useCallback, useState } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { useAsyncData } from "@/hooks/use-async-data";
import { applicationStatusLabel, candidateOf, jobOf, userName } from "@/lib/admin-api-adapters";
import { addApplicationNote, getApplicationById, getApplicationNotes, getApplicationStatusHistory, updateApplicationStatus } from "@/services/applications.service";
import type { BackendApplicationStatus } from "@/types/api";

const statuses: BackendApplicationStatus[] = ["new_application", "resume_under_review", "shortlisted", "technical_screening", "interview_scheduled", "selected", "rejected", "on_hold", "submitted_to_client", "client_approved", "client_rejected", "hired"];
const dateTime = (value?: string) => value ? new Date(value).toLocaleString() : "Not recorded";

export function ApplicationDetailView({ applicationId }: { applicationId: string }) {
  const fetcher = useCallback(async () => {
    const [application, notes, history] = await Promise.all([getApplicationById(applicationId), getApplicationNotes(applicationId), getApplicationStatusHistory(applicationId)]);
    return { application, notes, history };
  }, [applicationId]);
  const { data, isLoading, error, refetch, setData } = useAsyncData(fetcher);
  const [nextStatus, setNextStatus] = useState<BackendApplicationStatus | "">("");
  const [remarks, setRemarks] = useState("");
  const [note, setNote] = useState("");
  const [feedback, setFeedback] = useState("");
  const [savingStatus, setSavingStatus] = useState(false);
  const [savingNote, setSavingNote] = useState(false);

  async function saveStatus(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || !nextStatus || nextStatus === data.application.status) return;
    setSavingStatus(true); setFeedback("");
    try {
      const application = await updateApplicationStatus(data.application._id, nextStatus, remarks.trim() || undefined);
      setData({ ...data, application }); setNextStatus(""); setRemarks("");
      await refetch(); setFeedback("Application status updated.");
    } catch (cause) { setFeedback(cause instanceof Error ? cause.message : "Unable to update application status."); }
    finally { setSavingStatus(false); }
  }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!data || !note.trim()) return;
    setSavingNote(true); setFeedback("");
    try {
      const created = await addApplicationNote(data.application._id, note.trim());
      setData({ ...data, notes: [created, ...data.notes] }); setNote(""); setFeedback("Recruiter note added.");
    } catch (cause) { setFeedback(cause instanceof Error ? cause.message : "Unable to add recruiter note."); }
    finally { setSavingNote(false); }
  }

  if (isLoading) return <div className="flex min-h-64 items-center justify-center"><LoadingSpinner label="Loading application..." /></div>;
  if (!data) return <main className="p-8"><p className="text-rose-700">{error ?? "Application not found."}</p><button className="mt-3 text-blue-700" onClick={() => void refetch()}>Retry</button></main>;
  const { application, notes, history } = data;
  const candidate = candidateOf(application); const job = jobOf(application);
  return <main className="mx-auto max-w-6xl px-5 py-8">
    <Link className="text-sm font-semibold text-blue-700" href="/admin/applications">← Back to applications</Link>
    <section className="mt-5 rounded-2xl border bg-white p-6 shadow-sm"><div className="flex flex-wrap justify-between gap-4"><div><p className="text-xs font-semibold text-blue-700">{application.applicationId}</p><h1 className="mt-2 text-3xl font-semibold">Application detail</h1><p className="mt-2 text-sm text-slate-600">{candidate?.fullName ?? candidate?.name ?? "Candidate"} · {job?.jobTitle ?? "Job"}</p></div><StatusBadge label={applicationStatusLabel[application.status]} tone="info" /></div>{feedback && <p className="mt-4 text-sm text-blue-800">{feedback}</p>}</section>
    <section className="mt-6 rounded-2xl border bg-white p-6"><h2 className="text-lg font-semibold">Application record</h2><dl className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-3"><div><dt className="text-xs font-semibold uppercase text-slate-500">Candidate</dt><dd className="mt-1 text-sm">{candidate?.fullName ?? candidate?.name ?? "Unavailable"}</dd></div><div><dt className="text-xs font-semibold uppercase text-slate-500">Email</dt><dd className="mt-1 text-sm">{candidate?.email ?? "Unavailable"}</dd></div><div><dt className="text-xs font-semibold uppercase text-slate-500">Job</dt><dd className="mt-1 text-sm">{job?.jobTitle ?? "Unavailable"}</dd></div><div><dt className="text-xs font-semibold uppercase text-slate-500">Applied</dt><dd className="mt-1 text-sm">{dateTime(application.appliedAt)}</dd></div></dl></section>
    <section className="mt-6 rounded-2xl border bg-white p-6"><h2 className="text-lg font-semibold">Update status</h2><p className="mt-1 text-sm text-slate-500">Only application status is editable; recruiter assignment, client submissions, and interviews do not have admin APIs.</p><form className="mt-4 grid gap-3 sm:grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto]" onSubmit={saveStatus}><select required value={nextStatus} onChange={event => setNextStatus(event.target.value as BackendApplicationStatus)} className="rounded border p-2"><option value="">Select new status</option>{statuses.map(status => <option disabled={status === application.status} key={status} value={status}>{applicationStatusLabel[status]}</option>)}</select><input value={remarks} onChange={event => setRemarks(event.target.value)} placeholder="Optional status remarks" className="rounded border p-2"/><button disabled={savingStatus || !nextStatus} className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50">{savingStatus ? "Saving…" : "Update"}</button></form></section>
    <section className="mt-6 rounded-2xl border bg-white p-6"><h2 className="text-lg font-semibold">Status history</h2>{history.length ? <ol className="mt-4 space-y-3">{history.map(item => <li key={item._id} className="border-l-2 border-slate-200 pl-4"><p className="text-sm font-semibold">{applicationStatusLabel[item.newStatus]}</p><p className="mt-1 text-sm text-slate-600">{item.remarks || "No remarks provided."}</p><p className="mt-1 text-xs text-slate-500">{userName(item.changedBy)} · {dateTime(item.changedAt ?? item.createdAt)}</p></li>)}</ol> : <p className="mt-3 text-sm text-slate-500">No status changes have been recorded.</p>}</section>
    <section className="mt-6 rounded-2xl border bg-white p-6"><h2 className="text-lg font-semibold">Recruiter notes</h2><form className="mt-4 flex flex-col gap-3" onSubmit={saveNote}><textarea required value={note} onChange={event => setNote(event.target.value)} placeholder="Add an internal recruiter note" className="min-h-28 rounded border p-3"/><div><button disabled={savingNote || !note.trim()} className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50">{savingNote ? "Adding…" : "Add note"}</button></div></form>{notes.length ? <ol className="mt-5 space-y-3">{notes.map(item => <li key={item._id} className="rounded-lg bg-slate-50 p-4"><div className="flex flex-wrap justify-between gap-2"><p className="text-sm font-semibold">{userName(item.recruiter)}</p><time className="text-xs text-slate-500">{dateTime(item.createdAt)}</time></div><p className="mt-2 whitespace-pre-wrap text-sm text-slate-700">{item.note}</p></li>)}</ol> : <p className="mt-4 text-sm text-slate-500">No recruiter notes yet.</p>}</section>
  </main>;
}
