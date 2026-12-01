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
  if (isLoading || !form) return <LoadingSpinner label="Loading platform settings..." />;
  return <form className="mt-8 rounded-xl border bg-white p-6" onSubmit={save}><p className="text-sm text-slate-600">Only settings provided by the backend are editable. Email templates, MFA, retention, upload limits, and alert preferences have no settings API.</p>{feedback && <p className="mt-3 text-sm text-blue-800">{feedback}</p>}<div className="mt-5 grid gap-4 sm:grid-cols-2">{(["companyName", "companyEmail", "companyPhone", "timezone", "dateFormat", "applicationName"] as const).map(key => <label className="text-sm font-medium" key={key}>{key.replace(/([A-Z])/g, " $1")}<input required={key !== "companyPhone"} value={form[key] ?? ""} onChange={e => setForm({ ...form, [key]: e.target.value })} className="mt-1 block w-full rounded border p-2" type={key === "companyEmail" ? "email" : "text"}/></label>)}<label className="flex items-center gap-3 text-sm font-medium"><input checked={form.maintenanceMode} onChange={e => setForm({ ...form, maintenanceMode: e.target.checked })} type="checkbox"/>Maintenance mode</label></div><div className="mt-5 flex gap-3"><button disabled={busy} className="rounded bg-blue-700 px-4 py-2 text-white disabled:opacity-50">{busy ? "Saving…" : "Save platform settings"}</button><button type="button" onClick={() => void refetch()} className="rounded border px-4 py-2">Reload</button></div>{error && <p className="mt-3 text-rose-700">{error}</p>}</form>;
}
