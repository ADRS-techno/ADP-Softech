"use client";

import { useState } from "react";
import {
  PublicApiError,
  submitEmployerInquiry,
  type EmployerInquiryPayload,
} from "@/services/public-api";

const fieldClassName =
  "mt-2 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-900 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100";

export function EmployerInquiryForm() {
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [submittedInfo, setSubmittedInfo] = useState<{
    id: string;
    receivedAt: string;
    notificationFailed: boolean;
  } | null>(null);

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setErrorMessage(null);
    setIsSubmitting(true);

    const formData = new FormData(event.currentTarget);
    const str = (key: string) => String(formData.get(key) ?? "").trim();

    const payload: EmployerInquiryPayload = {
      companyName: str("companyName"),
      contactPerson: str("contactPerson"),
      email: str("email"),
      ...(str("phone") ? { phone: str("phone") } : {}),
      jobTitle: str("jobTitle"),
      skills: str("skills"),
      ...(str("experience") ? { experience: str("experience") } : {}),
      positions: Number(formData.get("positions")),
      workMode: str("workMode") as EmployerInquiryPayload["workMode"],
      location: str("location"),
      engagementType: str("engagementType") as EmployerInquiryPayload["engagementType"],
      ...(str("timeline") ? { timeline: str("timeline") } : {}),
      ...(str("message") ? { message: str("message") } : {}),
    };

    try {
      const result = await submitEmployerInquiry(payload);
      setSubmittedInfo({
        id: result.inquiry.id,
        receivedAt: result.inquiry.receivedAt,
        notificationFailed: result.notificationStatus === "failed",
      });
    } catch (error) {
      if (error instanceof PublicApiError) {
        if (error.status === 429) {
          setErrorMessage("Too many inquiries submitted. Please wait a few minutes and try again.");
        } else if (error.errors && error.errors.length > 0) {
          setErrorMessage(error.errors.join(" "));
        } else {
          setErrorMessage(error.message);
        }
      } else {
        setErrorMessage("Unable to submit your inquiry right now. Please try again.");
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  if (submittedInfo) {
    return (
      <section
        className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6"
        aria-live="polite"
      >
        <h2 className="text-xl font-semibold text-slate-950">
          Thank you for your inquiry
        </h2>
        <p className="mt-3 text-sm leading-6 text-slate-700">
          Your hiring requirements have been received (Reference ID:{" "}
          <span className="font-semibold text-slate-950">{submittedInfo.id}</span>).
          The ADP Softech team will review the details and respond using the contact
          information provided.
        </p>
        {submittedInfo.notificationFailed && (
          <p className="mt-3 text-sm text-amber-800" role="status">
            Your inquiry was recorded, but the internal email notification could not
            be delivered.
          </p>
        )}
        <button
          className="mt-5 text-sm font-semibold text-blue-700 hover:underline"
          onClick={() => {
            setSubmittedInfo(null);
            setErrorMessage(null);
          }}
          type="button"
        >
          Submit another inquiry
        </button>
      </section>
    );
  }

  return (
    <form className="space-y-5" onSubmit={handleSubmit}>
      {errorMessage && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs sm:text-sm font-medium text-rose-700"
        >
          {errorMessage}
        </div>
      )}

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          Company name *
          <input className={fieldClassName} name="companyName" minLength={2} maxLength={150} required />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Contact person *
          <input className={fieldClassName} name="contactPerson" minLength={2} maxLength={150} required />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Business email *
          <input className={fieldClassName} name="email" type="email" maxLength={254} required />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Phone
          <input className={fieldClassName} name="phone" type="tel" maxLength={40} />
        </label>
        <label className="text-sm font-medium text-slate-700 sm:col-span-2">
          Job title / role *
          <input className={fieldClassName} name="jobTitle" minLength={2} maxLength={200} required />
        </label>
      </div>

      <label className="block text-sm font-medium text-slate-700">
        Required skills *
        <textarea className={`${fieldClassName} min-h-24`} name="skills" minLength={2} maxLength={3000} required />
      </label>

      <div className="grid gap-5 sm:grid-cols-2">
        <label className="text-sm font-medium text-slate-700">
          Experience range
          <input className={fieldClassName} name="experience" maxLength={100} placeholder="e.g. 3-5 years" />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Number of positions *
          <input className={fieldClassName} name="positions" type="number" min={1} max={10000} required />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Work mode *
          <select className={fieldClassName} name="workMode" required>
            <option value="">Select</option>
            <option value="Remote">Remote</option>
            <option value="Hybrid">Hybrid</option>
            <option value="On-site">On-site</option>
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Location *
          <input className={fieldClassName} name="location" minLength={2} maxLength={150} required />
        </label>
        <label className="text-sm font-medium text-slate-700">
          Engagement type *
          <select className={fieldClassName} name="engagementType" required>
            <option value="">Select</option>
            <option value="Permanent">Permanent</option>
            <option value="Contract">Contract</option>
            <option value="Contract-to-hire">Contract-to-hire</option>
            <option value="Dedicated team">Dedicated team</option>
          </select>
        </label>
        <label className="text-sm font-medium text-slate-700">
          Expected timeline
          <input className={fieldClassName} name="timeline" maxLength={100} placeholder="e.g. 30 days" />
        </label>
      </div>

      <label className="block text-sm font-medium text-slate-700">
        Additional message
        <textarea className={`${fieldClassName} min-h-28`} name="message" maxLength={3000} />
      </label>

      <button
        className="rounded-lg bg-[oklch(39.8%_0.07_227.392)] px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#07394B] disabled:cursor-not-allowed disabled:opacity-60"
        disabled={isSubmitting}
        type="submit"
      >
        {isSubmitting ? "Sending inquiry..." : "Send hiring inquiry"}
      </button>
    </form>
  );
}
