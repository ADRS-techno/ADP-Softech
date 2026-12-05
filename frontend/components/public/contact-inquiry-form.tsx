"use client";

import { useState } from "react";
import { submitContactInquiry } from "@/services/inquiries.service";

export function ContactInquiryForm() {
  const [submitted, setSubmitted] = useState<{
    id: string;
    receivedAt: string;
    notificationStatus?: "sent" | "disabled" | "failed";
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  if (submitted) {
    return (
      <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-5" aria-live="polite">
        <h3 className="font-semibold text-slate-950">Your enquiry has been received</h3>
        <p className="mt-2 text-sm leading-6 text-slate-700">Our team will review your message and respond using the email address provided.</p>
        <p className="mt-2 text-xs text-slate-600">Inquiry reference: {submitted.id} · Received {new Date(submitted.receivedAt).toLocaleString()}</p>
        {submitted.notificationStatus === "failed" && <p className="mt-3 text-sm text-amber-800" role="status">Your enquiry was recorded, but the internal email notification could not be delivered.</p>}
        <button className="mt-4 text-sm font-semibold text-blue-700" onClick={() => setSubmitted(null)} type="button">Send another enquiry</button>
      </div>
    );
  }

  return (
    <form className="mt-7 space-y-5" onSubmit={async (event) => {
      event.preventDefault();
      setBusy(true);
      setError("");
      const data = new FormData(event.currentTarget);
      try {
        const inquiry = await submitContactInquiry({
          name: String(data.get("name") ?? "").trim(),
          email: String(data.get("email") ?? "").trim(),
          message: String(data.get("message") ?? "").trim(),
        });
        setSubmitted(inquiry);
      } catch (cause) {
        setError(cause instanceof Error ? cause.message : "Unable to submit your enquiry.");
      } finally {
        setBusy(false);
      }
    }}>
      <label className="block text-sm font-medium text-slate-700">Your name<input autoComplete="name" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" name="name" required /></label>
      <label className="block text-sm font-medium text-slate-700">Work email<input autoComplete="email" className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" name="email" type="email" required /></label>
      <label className="block text-sm font-medium text-slate-700">How can we help?<textarea className="mt-2 w-full rounded-lg border border-slate-300 px-3 py-2.5 outline-none focus:border-blue-600 focus:ring-2 focus:ring-blue-100" name="message" required rows={4} /></label>
      {error && <p className="text-sm text-rose-700" role="alert">{error}</p>}
      <button className="rounded-lg bg-blue-700 px-5 py-3 text-sm font-semibold text-white hover:bg-blue-800 disabled:opacity-60" disabled={busy} type="submit">{busy ? "Sending…" : "Send enquiry"}</button>
    </form>
  );
}
