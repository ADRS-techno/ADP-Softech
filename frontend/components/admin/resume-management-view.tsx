"use client";

import { type ChangeEvent, type FormEvent, useCallback, useState } from "react";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { useAsyncData } from "@/hooks/use-async-data";
import {
  getCandidateResumes,
  getResumeDownloadUrl,
  uploadCandidateResume,
} from "@/services/admin-management.service";
import { ApiClientError } from "@/services/api-client";

const objectIdPattern = /^[a-fA-F0-9]{24}$/;

function describeResumeError(error: unknown, fallback: string) {
  if (error instanceof ApiClientError) {
    if (error.status === 400) return "The Candidate ObjectId is invalid.";
    if (error.status === 401) return "Your session has expired. Please sign in again.";
    if (error.status === 403) return "You do not have access to this candidate's resumes.";
    if (error.status === 404) return "The selected candidate or resume could not be found.";
  }

  if (error instanceof Error && error.message === "Candidate not found") {
    return "The selected candidate could not be found.";
  }
  if (error instanceof Error && error.message === "Access denied to this candidate") {
    return "You do not have access to this candidate's resumes.";
  }

  return error instanceof Error ? error.message : fallback;
}

export function ResumeManagementView() {
  const [candidateId, setCandidateId] = useState("");
  const [activeCandidateId, setActiveCandidateId] = useState("");
  const [loadRequest, setLoadRequest] = useState(0);
  const [inputError, setInputError] = useState("");

  function loadResumes(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const nextCandidateId = candidateId.trim();

    if (!objectIdPattern.test(nextCandidateId)) {
      setInputError("Enter a valid 24-character MongoDB Candidate ObjectId.");
      setActiveCandidateId("");
      return;
    }

    setInputError("");
    setActiveCandidateId(nextCandidateId);
    setLoadRequest((current) => current + 1);
  }

  return (
    <main className="mx-auto max-w-6xl px-5 py-8">
      <h1 className="text-3xl font-semibold">Resume Management</h1>
      <p className="mt-2 text-sm text-slate-600">
        The backend exposes resumes by candidate ID; there is no global-resume listing or parsed-profile API.
      </p>

      <form className="mt-6 flex flex-wrap gap-3" onSubmit={loadResumes}>
        <div className="w-full max-w-lg">
          <label className="mb-1 block text-sm font-medium text-slate-700" htmlFor="resume-candidate-id">
            Candidate ObjectId
          </label>
          <input
            id="resume-candidate-id"
            value={candidateId}
            onChange={(event) => {
              setCandidateId(event.target.value);
              setInputError("");
            }}
            aria-describedby={inputError ? "resume-candidate-id-error" : undefined}
            aria-invalid={Boolean(inputError)}
            placeholder="24-character Candidate ObjectId"
            className="w-full rounded border p-2"
          />
          {inputError && (
            <p id="resume-candidate-id-error" className="mt-2 text-sm text-rose-700" role="alert">
              {inputError}
            </p>
          )}
        </div>
        <button className="self-start rounded bg-blue-700 px-4 py-2 text-white" type="submit">
          Load resumes
        </button>
      </form>

      {activeCandidateId && (
        <CandidateResumes
          key={`${activeCandidateId}-${loadRequest}`}
          candidateId={activeCandidateId}
        />
      )}
    </main>
  );
}

function CandidateResumes({ candidateId }: { candidateId: string }) {
  const [feedback, setFeedback] = useState("");
  const [uploading, setUploading] = useState(false);
  const fetchResumes = useCallback(() => getCandidateResumes(candidateId), [candidateId]);
  const { data, isLoading, error, refetch } = useAsyncData(fetchResumes);

  async function upload(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    if (!file) return;

    setUploading(true);
    setFeedback("");
    try {
      await uploadCandidateResume(candidateId, file);
      await refetch();
      setFeedback("Resume uploaded.");
    } catch (error) {
      setFeedback(describeResumeError(error, "Unable to upload resume."));
    } finally {
      setUploading(false);
      event.target.value = "";
    }
  }

  async function download(resumeId?: string) {
    if (!resumeId) return;

    setFeedback("");
    try {
      window.open(
        await getResumeDownloadUrl(candidateId, resumeId),
        "_blank",
        "noopener,noreferrer",
      );
    } catch (error) {
      setFeedback(describeResumeError(error, "Unable to prepare download."));
    }
  }

  const loadError = error ? describeResumeError(error, "Unable to load resumes.") : "";

  return (
    <section className="mt-5" aria-live="polite">
      <p className="text-sm text-slate-600">
        Showing resumes for candidate <span className="font-mono text-slate-800">{candidateId}</span>.
      </p>

      <div className="mt-4">
        <label className="inline-block rounded border px-4 py-2 text-sm font-semibold">
          {uploading ? "Uploading…" : "Upload resume"}
          <input
            disabled={uploading}
            onChange={upload}
            type="file"
            className="sr-only"
            accept=".pdf,.doc,.docx"
          />
        </label>
      </div>

      {feedback && <p className="mt-3 text-sm text-blue-800" role="status">{feedback}</p>}
      {isLoading ? (
        <LoadingSpinner label="Loading resumes..." />
      ) : loadError ? (
        <p className="mt-6 text-rose-700" role="alert">{loadError}</p>
      ) : data?.length === 0 ? (
        <p className="mt-6 rounded-xl border bg-white p-5 text-sm text-slate-600">
          No resumes have been uploaded for this candidate.
        </p>
      ) : (
        <div className="mt-6 overflow-x-auto rounded-xl border">
          <table className="w-full text-sm">
            <thead>
              <tr className="bg-slate-50 text-left">
                <th className="p-3">File</th>
                <th>Version</th>
                <th>Size</th>
                <th>Uploaded</th>
                <th className="p-3">Action</th>
              </tr>
            </thead>
            <tbody>
              {data?.map((resume) => (
                <tr className="border-t" key={resume._id ?? resume.id}>
                  <td className="p-3">{resume.originalFileName}</td>
                  <td>{resume.version}</td>
                  <td>{Math.ceil(resume.fileSize / 1024)} KB</td>
                  <td>{new Date(resume.uploadedAt).toLocaleString()}</td>
                  <td className="p-3">
                    <button
                      className="text-blue-700"
                      onClick={() => void download(resume._id ?? resume.id)}
                      type="button"
                    >
                      Download
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
