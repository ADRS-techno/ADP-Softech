"use client";
import { type FormEvent, useCallback, useState } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useAsyncData } from "@/hooks/use-async-data";
import { getSettings, updateSettings } from "@/services/admin-management.service";
export function PlatformSettingsForm() {
  const fetchSettings = useCallback(() => getSettings(), []);
  const { data: form, setData: setForm, isLoading, error, refetch } = useAsyncData(fetchSettings);
  const [feedback, setFeedback] = useState(""); const [busy, setBusy] = useState(false);
  async function save(event: FormEvent) { event.preventDefault(); if (!form) return; setBusy(true); try { const result = await updateSettings(form); setForm(result); setFeedback("Platform settings saved."); } catch (cause) { setFeedback(cause instanceof Error ? cause.message : "Unable to save settings."); } finally { setBusy(false); } }
  if (isLoading) return <LoadingSpinner label="Loading platform settings..." />;
  if (error || !form) {
    return (
      <div
        className="mt-8 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
        role="alert"
      >
        <p>{error ?? "Platform settings are unavailable."}</p>
        <button
          className="mt-3 rounded-lg border border-rose-300 bg-white px-3 py-1.5 text-xs font-semibold text-rose-800 hover:bg-rose-100"
          onClick={() => void refetch()}
          type="button"
        >
          Retry
        </button>
      </div>
    );
  }
  return <form className="mt-8 rounded-xl border bg-white p-6" onSubmit={save}>
    <p className="text-sm text-slate-600">Configure candidate acknowledgements and internal inquiry alerts. SMTP delivery must also be configured on the backend.</p>
    {feedback && <p className="mt-3 text-sm text-blue-800" role="status">{feedback}</p>}
    <div className="mt-5 grid gap-4 sm:grid-cols-2">
      {(["companyName", "companyEmail", "companyPhone", "timezone", "dateFormat", "applicationName"] as const).map(key => <label className="text-sm font-medium" key={key}>{key.replace(/([A-Z])/g, " $1")}<input required={key !== "companyPhone"} value={form[key] ?? ""} onChange={e => setForm({ ...form, [key]: e.target.value })} className="mt-1 block w-full rounded border p-2" type={key === "companyEmail" ? "email" : "text"}/></label>)}
      <label className="flex items-center gap-3 text-sm font-medium"><input checked={form.maintenanceMode} onChange={e => setForm({ ...form, maintenanceMode: e.target.checked })} type="checkbox"/>Maintenance mode</label>
    </div>
    <fieldset className="mt-6 rounded-lg border border-slate-200 p-4">
      <legend className="px-1 text-sm font-semibold text-slate-900">Email workflows</legend>
      <div className="space-y-3">
        <label className="flex items-start gap-3 text-sm">
          <input checked={form.notificationSettings.candidateAcknowledgementEnabled} onChange={e => setForm({ ...form, notificationSettings: { ...form.notificationSettings, candidateAcknowledgementEnabled: e.target.checked } })} type="checkbox"/>
          <span><span className="font-medium">Candidate application acknowledgement</span><span className="block text-xs text-slate-600">Send a receipt after an application is accepted.</span></span>
        </label>
        <label className="flex items-start gap-3 text-sm">
          <input checked={form.notificationSettings.internalNotificationEnabled} onChange={e => setForm({ ...form, notificationSettings: { ...form.notificationSettings, internalNotificationEnabled: e.target.checked } })} type="checkbox"/>
          <span><span className="font-medium">Internal inquiry notifications</span><span className="block text-xs text-slate-600">Notify the listed recipients about public contact and employer inquiries.</span></span>
        </label>
        <label className="block text-sm font-medium">
          Internal recipient emails
          <textarea className="mt-1 block min-h-20 w-full rounded border p-2" onChange={e => setForm({ ...form, notificationSettings: { ...form.notificationSettings, internalRecipients: e.target.value.split(/[,\n;]/).map(value => value.trim()).filter(Boolean) } })} placeholder="recruiting@example.com, operations@example.com" value={form.notificationSettings.internalRecipients.join(", ")}/>
          <span className="mt-1 block text-xs font-normal text-slate-600">Separate addresses with commas or new lines. Required when internal notifications are enabled.</span>
        </label>
      </div>
    </fieldset>
    <div className="mt-5 flex gap-3"><button disabled={busy} className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50">{busy ? "Saving…" : "Save platform settings"}</button><button type="button" onClick={() => void refetch()} className="rounded border px-4 py-2">Reload</button></div>
    {error && <p className="mt-3 text-rose-700" role="alert">{error}</p>}
  </form>;
}
