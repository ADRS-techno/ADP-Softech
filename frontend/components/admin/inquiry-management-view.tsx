"use client";

import { useEffect, useState } from "react";
import { useAuth } from "@/hooks/use-auth";
import {
  getAdminInquiries,
  updateContactInquiryStatus,
  updateEmployerInquiryStatus,
  type ContactInquiryRecord,
  type EmployerInquiryRecord,
} from "@/services/inquiries.service";

type InquiryData = {
  employer: EmployerInquiryRecord[];
  contact: ContactInquiryRecord[];
};

const panelClass = "rounded-xl border border-slate-200 bg-white p-5 shadow-sm";
const selectClass = "rounded border border-slate-300 bg-white px-2 py-1.5 text-sm";

function EmployerInquiries({
  inquiries,
  canEdit,
  onStatusChange,
}: {
  inquiries: EmployerInquiryRecord[];
  canEdit: boolean;
  onStatusChange: (id: string, status: EmployerInquiryRecord["status"]) => Promise<void>;
}) {
  if (inquiries.length === 0) {
    return <p className="text-sm text-slate-600">No employer inquiries have been submitted.</p>;
  }

  return (
    <div className="space-y-4">
      {inquiries.map((inquiry) => (
        <article className="rounded-lg border border-slate-200 p-4" key={inquiry._id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold text-slate-950">{inquiry.companyName} — {inquiry.jobTitle}</h3>
              <p className="mt-1 text-sm text-slate-600">
                {inquiry.contactPerson} · <a className="text-blue-700 underline" href={`mailto:${inquiry.email}`}>{inquiry.email}</a>
                {inquiry.phone ? ` · ${inquiry.phone}` : ""}
              </p>
            </div>
            <select
              aria-label={`Employer inquiry status for ${inquiry.companyName}`}
              className={`${selectClass} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500`}
              disabled={!canEdit}
              onChange={(event) => void onStatusChange(inquiry._id, event.currentTarget.value as EmployerInquiryRecord["status"])}
              value={inquiry.status}
            >
              <option value="new">New</option>
              <option value="in_review">In review</option>
              <option value="converted_to_jd">Converted to JD</option>
            </select>
          </div>
          <dl className="mt-3 grid gap-2 text-sm sm:grid-cols-2">
            <div><dt className="font-medium text-slate-500">Skills / technologies</dt><dd className="text-slate-800">{inquiry.skills}</dd></div>
            <div><dt className="font-medium text-slate-500">Roles</dt><dd className="text-slate-800">{inquiry.positions} · {inquiry.location} · {inquiry.workMode}</dd></div>
            <div><dt className="font-medium text-slate-500">Engagement</dt><dd className="text-slate-800">{inquiry.engagementType}{inquiry.experience ? ` · ${inquiry.experience}` : ""}{inquiry.timeline ? ` · ${inquiry.timeline}` : ""}</dd></div>
            {inquiry.message && <div><dt className="font-medium text-slate-500">Message</dt><dd className="whitespace-pre-wrap text-slate-800">{inquiry.message}</dd></div>}
          </dl>
          <p className="mt-3 text-xs text-slate-500">Received {new Date(inquiry.createdAt).toLocaleString()}</p>
        </article>
      ))}
    </div>
  );
}

function ContactInquiries({
  inquiries,
  canEdit,
  onStatusChange,
}: {
  inquiries: ContactInquiryRecord[];
  canEdit: boolean;
  onStatusChange: (id: string, status: ContactInquiryRecord["status"]) => Promise<void>;
}) {
  if (inquiries.length === 0) {
    return <p className="text-sm text-slate-600">No contact inquiries have been submitted.</p>;
  }

  return (
    <div className="space-y-4">
      {inquiries.map((inquiry) => (
        <article className="rounded-lg border border-slate-200 p-4" key={inquiry._id}>
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <h3 className="font-semibold text-slate-950">{inquiry.name}</h3>
              <p className="mt-1 text-sm text-slate-600">
                <a className="text-blue-700 underline" href={`mailto:${inquiry.email}`}>{inquiry.email}</a>
              </p>
            </div>
            <select
              aria-label={`Contact inquiry status for ${inquiry.name}`}
              className={`${selectClass} disabled:cursor-not-allowed disabled:bg-slate-100 disabled:text-slate-500`}
              disabled={!canEdit}
              onChange={(event) => void onStatusChange(inquiry._id, event.currentTarget.value as ContactInquiryRecord["status"])}
              value={inquiry.status}
            >
              <option value="new">New</option>
              <option value="in_review">In review</option>
              <option value="resolved">Resolved</option>
            </select>
          </div>
          <p className="mt-3 whitespace-pre-wrap text-sm leading-6 text-slate-800">{inquiry.message}</p>
          <p className="mt-3 text-xs text-slate-500">Received {new Date(inquiry.createdAt).toLocaleString()}</p>
        </article>
      ))}
    </div>
  );
}

export function InquiryManagementView() {
  const { hasPermission } = useAuth("admin");
  const canEdit = hasPermission("inquiries.edit");
  const [data, setData] = useState<InquiryData>({ employer: [], contact: [] });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    getAdminInquiries()
      .then((result) => {
        if (active) setData(result);
      })
      .catch((cause: unknown) => {
        if (active) setError(cause instanceof Error ? cause.message : "Unable to load inquiries.");
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, []);

  async function changeEmployerStatus(
    id: string,
    status: EmployerInquiryRecord["status"],
  ) {
    setError("");
    try {
      await updateEmployerInquiryStatus(id, status);
      setData((current) => ({
        ...current,
        employer: current.employer.map((inquiry) =>
          inquiry._id === id ? { ...inquiry, status } : inquiry,
        ),
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update employer inquiry.");
    }
  }

  async function changeContactStatus(id: string, status: ContactInquiryRecord["status"]) {
    setError("");
    try {
      await updateContactInquiryStatus(id, status);
      setData((current) => ({
        ...current,
        contact: current.contact.map((inquiry) =>
          inquiry._id === id ? { ...inquiry, status } : inquiry,
        ),
      }));
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : "Unable to update contact inquiry.");
    }
  }

  return (
    <main className="mx-auto max-w-6xl space-y-6 p-4 sm:p-6">
      <header>
        <p className="text-sm font-semibold uppercase tracking-wide text-blue-700">Business development</p>
        <h1 className="mt-1 text-2xl font-bold text-slate-950">Public inquiries</h1>
        <p className="mt-2 text-sm text-slate-600">Review hiring requests and contact messages submitted through the public website.</p>
      </header>
      {error && <p className="rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800" role="alert">{error}</p>}
      {loading ? (
        <p className={panelClass} role="status">Loading inquiries…</p>
      ) : (
        <>
          <section aria-labelledby="employer-inquiries-heading" className={panelClass}>
            <h2 className="mb-4 text-lg font-semibold text-slate-950" id="employer-inquiries-heading">Employer hiring inquiries</h2>
            <EmployerInquiries canEdit={canEdit} inquiries={data.employer} onStatusChange={changeEmployerStatus} />
          </section>
          <section aria-labelledby="contact-inquiries-heading" className={panelClass}>
            <h2 className="mb-4 text-lg font-semibold text-slate-950" id="contact-inquiries-heading">Contact inquiries</h2>
            <ContactInquiries canEdit={canEdit} inquiries={data.contact} onStatusChange={changeContactStatus} />
          </section>
        </>
      )}
    </main>
  );
}
