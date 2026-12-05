"use client";

import { useState } from "react";
import {
  submitEmployerInquiry,
  type EmployerInquiryInput,
} from "@/services/inquiries.service";

const fieldClassName =
  "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

function getWorkMode(value: string): EmployerInquiryInput["workMode"] | null {
  if (value === "Remote" || value === "Hybrid" || value === "On-site") return value;
  return null;
}

function getEngagementType(
  value: string,
): EmployerInquiryInput["engagementType"] | null {
  if (
    value === "Permanent" ||
    value === "Contract" ||
    value === "Contract-to-hire" ||
    value === "Dedicated team"
  ) {
    return value;
  }
  return null;
}

export function EmployerInquiryForm() {
  const [submitted, setSubmitted] = useState<{
    id: string;
    receivedAt: string;
    notificationStatus?: "sent" | "disabled" | "failed";
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (submitted) {
    return (
      <section className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6" aria-live="polite">
        <h2 className="text-xl font-semibold text-slate-950">Thank you for your inquiry</h2>
        <p className="mt-3 text-sm leading-6 text-slate-700">Your hiring requirements have been recorded. Our team will review them and respond using the contact details provided.</p>
        <p className="mt-2 text-xs text-slate-600">Inquiry reference: {submitted.id} · Received {new Date(submitted.receivedAt).toLocaleString()}</p>
        {submitted.notificationStatus === "failed" && <p className="mt-3 text-sm text-amber-800" role="status">Your inquiry was recorded, but the internal email notification could not be delivered.</p>}
        <button className="mt-5 text-sm font-semibold text-blue-700" onClick={() => setSubmitted(null)} type="button">Submit another inquiry</button>
      </section>
    );
  }

  return (
    <form className="space-y-5" onSubmit={async (event) => {
      event.preventDefault();
      setBusy(true);
      setError("");
      const data = new FormData(event.currentTarget);
      const value = (name: string) => String(data.get(name) ?? "").trim();
      const workMode = getWorkMode(value("workMode"));
      const engagementType = getEngagementType(value("engagementType"));
      if (!workMode || !engagementType) {
        setError("Select a valid work mode and engagement type.");
        setBusy(false);
        return;
      }

      try {
        const inquiry = await submitEmployerInquiry({
          companyName: value("companyName"),
          contactPerson: value("contactPerson"),
          email: value("email"),
          phone: value("phone") || undefined,
          jobTitle: value("jobTitle"),
          skills: value("skills"),
          experience: value("experience") || undefined,
          positions: Number(value("positions")),
          workMode,
          location: value("location"),
          engagementType,
          timeline: value("timeline") || undefined,
          message: value("message") || undefined,
        });
        setSubmitted(inquiry);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Unable to submit your inquiry.");
      } finally {
        setBusy(false);
      }
    }}>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">Company name *<input className={fieldClassName} name="companyName" required /></label>
        <label className="text-sm font-medium text-slate-700">Contact person *<input className={fieldClassName} name="contactPerson" required /></label>
        <label className="text-sm font-medium text-slate-700">Business email *<input className={fieldClassName} name="email" type="email" required /></label>
        <label className="text-sm font-medium text-slate-700">Phone<input className={fieldClassName} name="phone" type="tel" /></label>
        <label className="text-sm font-medium text-slate-700 sm:col-span-2">Job title / role *<input className={fieldClassName} name="jobTitle" required /></label>
      </div>
      <label className="block text-sm font-medium text-slate-700">Required skills *<textarea className={`${fieldClassName} min-h-24`} name="skills" required /></label>
      <div className="grid gap-5 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">Experience range<input className={fieldClassName} name="experience" placeholder="e.g. 3-5 years" /></label>
        <label className="text-sm font-medium text-slate-700">Number of positions *<input className={fieldClassName} name="positions" type="number" min="1" required /></label>
        <label className="text-sm font-medium text-slate-700">Work mode<select className={fieldClassName} name="workMode" required><option value="">Select</option><option>Remote</option><option>Hybrid</option><option>On-site</option></select></label>
        <label className="text-sm font-medium text-slate-700">Location *<input className={fieldClassName} name="location" required /></label>
        <label className="text-sm font-medium text-slate-700">Engagement type<select className={fieldClassName} name="engagementType" required><option value="">Select</option><option>Permanent</option><option>Contract</option><option>Contract-to-hire</option><option>Dedicated team</option></select></label>
        <label className="text-sm font-medium text-slate-700">Expected timeline<input className={fieldClassName} name="timeline" placeholder="e.g. 30 days" /></label>
      </div>
      <label className="block text-sm font-medium text-slate-700">Additional message<textarea className={`${fieldClassName} min-h-28`} name="message" /></label>
      {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
      <button className="rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60" disabled={busy} type="submit">{busy ? "Sending…" : "Send hiring inquiry"}</button>
    </form>
  );
}
