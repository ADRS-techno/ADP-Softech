"use client";

import Link from "next/link";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import { ApiClientError } from "@/services/api-client";
import { getApplicationById } from "@/services/applications.service";
import {
  addATSRecruiterNote,
  getATSAnalysis,
  getATSAnalysisHistory,
  overrideATSAssessment,
  reprocessATSAnalysis,
  requestATSAnalysis,
  retryATSAnalysis,
} from "@/services/ats.service";
import type { ATSAnalysis } from "@/types/admin-workflows";
import type { ApiApplication } from "@/types/api";
import { LoadingSpinner } from "@/components/ui/loading-spinner";
import { StatusBadge } from "@/components/ui/status-badge";
import { AtsScoreGauge } from "@/components/ui/ats-score-gauge";

function candidateOf(application: ApiApplication) {
  return typeof application.candidate === "string"
    ? null
    : application.candidate;
}

function jobOf(application: ApiApplication) {
  return typeof application.job === "string" ? null : application.job;
}

function labelForBand(band?: string) {
  if (!band) return "Not scored";
  return band
    .split("_")
    .map((part) => part[0].toUpperCase() + part.slice(1))
    .join(" ");
}

function formatDate(value?: string) {
  if (!value) return "—";
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "—" : date.toLocaleString();
}

export function AtsReportLiveDetailView({
  applicationId,
}: {
  applicationId: string;
}) {
  const [application, setApplication] = useState<ApiApplication | null>(null);
  const [analysis, setAnalysis] = useState<ATSAnalysis | null>(null);
  const [history, setHistory] = useState<ATSAnalysis[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState("");
  const [actionError, setActionError] = useState("");
  const [actionMessage, setActionMessage] = useState("");
  const [busyAction, setBusyAction] = useState("");
  const [note, setNote] = useState("");
  const [decision, setDecision] = useState<
    "shortlist" | "review" | "reject"
  >("review");
  const [assessmentScore, setAssessmentScore] = useState("");
  const [assessmentReason, setAssessmentReason] = useState("");

  const load = useCallback(async () => {
    try {
      const [applicationData, analysisData] = await Promise.all([
        getApplicationById(applicationId),
        getATSAnalysis(applicationId).catch((cause: unknown) => {
          if (cause instanceof ApiClientError && cause.status === 404) {
            return null;
          }
          throw cause;
        }),
      ]);
      setApplication(applicationData);
      setAnalysis(analysisData);
      setDecision(analysisData?.recruiterAssessment?.decision ?? "review");
      setAssessmentScore(
        analysisData?.recruiterAssessment?.score === undefined
          ? ""
          : String(analysisData.recruiterAssessment.score),
      );
      setAssessmentReason(analysisData?.recruiterAssessment?.reason ?? "");
      setHistory(
        analysisData ? await getATSAnalysisHistory(applicationId) : [],
      );
      setError("");
    } catch (cause) {
      setError(
        cause instanceof Error
          ? cause.message
          : "Unable to load the ATS analysis.",
      );
      setApplication(null);
      setAnalysis(null);
      setHistory([]);
    } finally {
      setIsLoading(false);
    }
  }, [applicationId]);

  useEffect(() => {
    let active = true;
    async function fetchInitialData() {
      try {
        const [applicationData, analysisData] = await Promise.all([
          getApplicationById(applicationId),
          getATSAnalysis(applicationId).catch((cause: unknown) => {
            if (cause instanceof ApiClientError && cause.status === 404) {
              return null;
            }
            throw cause;
          }),
        ]);
        const historyData = analysisData
          ? await getATSAnalysisHistory(applicationId)
          : [];
        if (!active) return;
        setApplication(applicationData);
        setAnalysis(analysisData);
        setDecision(analysisData?.recruiterAssessment?.decision ?? "review");
        setAssessmentScore(
          analysisData?.recruiterAssessment?.score === undefined
            ? ""
            : String(analysisData.recruiterAssessment.score),
        );
        setAssessmentReason(analysisData?.recruiterAssessment?.reason ?? "");
        setHistory(historyData);
        setError("");
      } catch (cause) {
        if (!active) return;
        setError(
          cause instanceof Error
            ? cause.message
            : "Unable to load the ATS analysis.",
        );
        setApplication(null);
        setAnalysis(null);
        setHistory([]);
      } finally {
        if (active) setIsLoading(false);
      }
    }
    void fetchInitialData();
    return () => {
      active = false;
    };
  }, [applicationId]);

  async function runAction(
    label: string,
    action: () => Promise<unknown>,
  ): Promise<boolean> {
    setBusyAction(label);
    setActionError("");
    setActionMessage("");
    try {
      await action();
      setActionMessage(label);
      await load();
      return true;
    } catch (cause) {
      setActionError(
        cause instanceof Error ? cause.message : "The ATS action failed.",
      );
      return false;
    } finally {
      setBusyAction("");
    }
  }

  async function saveNote(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const trimmed = note.trim();
    if (!trimmed) return;
    const saved = await runAction("Recruiter note saved.", () =>
      addATSRecruiterNote(applicationId, trimmed),
    );
    if (saved) setNote("");
  }

  async function saveAssessment(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!analysis) return;
    const score = assessmentScore.trim()
      ? Number(assessmentScore)
      : undefined;
    await runAction("Recruiter assessment saved.", () =>
      overrideATSAssessment(analysis._id, {
        decision,
        score,
        reason: assessmentReason.trim(),
      }),
    );
  }

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <LoadingSpinner label="Loading ATS report..." />
      </div>
    );
  }

  if (error || !application) {
    return (
      <main className="mx-auto max-w-[1440px] px-4 py-8 sm:px-6 xl:px-8">
        <Link className="text-sm font-semibold text-blue-700" href="/admin/ats">
          ← Back to ATS reports
        </Link>
        <div className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-5">
          <p className="font-semibold text-rose-950">ATS report unavailable</p>
          <p className="mt-1 text-sm text-rose-800">
            {error || "Application data could not be loaded."}
          </p>
          <button
            className="mt-3 text-sm font-semibold underline"
            onClick={() => void load()}
            type="button"
          >
            Retry
          </button>
        </div>
      </main>
    );
  }

  const candidate = candidateOf(application);
  const job = jobOf(application);
  const score = analysis?.overallScore ?? 0;
  const isPending =
    analysis?.processingStatus === "pending" ||
    analysis?.processingStatus === "processing";

  return (
    <main className="mx-auto max-w-[1440px] px-4 py-6 sm:px-6 sm:py-8 xl:px-8">
      <Link className="inline-flex min-h-9 items-center text-sm font-semibold text-blue-700 transition hover:text-blue-900" href="/admin/ats">
        ← <span className="ml-2">ATS reports</span>
      </Link>
      <header className="mt-4 flex flex-col justify-between gap-5 overflow-hidden rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:flex-row sm:items-center sm:p-7">
        <div className="flex min-w-0 items-start gap-4">
          <span className="flex size-14 shrink-0 items-center justify-center rounded-2xl bg-blue-50 text-sm font-bold text-blue-800 ring-1 ring-blue-100">
            {(candidate?.fullName ?? candidate?.name ?? "CA")
              .split(" ")
              .filter(Boolean)
              .slice(0, 2)
              .map((part) => part[0])
              .join("")
              .toUpperCase()}
          </span>
          <div className="min-w-0">
            <p className="text-xs font-bold uppercase tracking-[0.14em] text-blue-700">
              ATS analysis <span className="mx-1 text-slate-300">/</span>{" "}
              Application {application.applicationId}
            </p>
            <h1 className="mt-2 break-words text-2xl font-semibold tracking-tight text-slate-950 sm:text-3xl">
              {candidate?.fullName ?? candidate?.name ?? "Candidate"}
            </h1>
            <p className="mt-2 text-sm text-slate-600">
              {job?.jobId ?? "Job"} · {job?.jobTitle ?? "Job details unavailable"}
            </p>
            {candidate?.email && (
              <p className="mt-1 break-all text-xs text-slate-500 sm:break-normal">{candidate.email}</p>
            )}
          </div>
        </div>
        <div className="flex flex-wrap gap-2 sm:justify-end">
          {analysis ? (
            <>
            <StatusBadge
              label={analysis.processingStatus}
              tone={
                analysis.processingStatus === "completed"
                  ? "success"
                  : analysis.processingStatus === "failed"
                    ? "danger"
                    : "info"
              }
            />
            <StatusBadge label={labelForBand(analysis.scoreBand)} tone="info" />
            </>
          ) : (
            <StatusBadge label="No analysis yet" tone="warning" />
          )}
        </div>
      </header>

      <section aria-label="Application analysis metadata" className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {[
          ["Application", application.applicationId],
          ["Resume version", analysis ? `v${analysis.resumeVersion}` : "—"],
          ["Job version", analysis ? `v${analysis.jobVersion}` : "—"],
          ["Last analyzed", analysis ? formatDate(analysis.createdAt) : "Not analyzed"],
        ].map(([label, value]) => (
          <article className="rounded-xl border border-slate-200 bg-white px-4 py-3.5 shadow-sm sm:px-5" key={label}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{label}</p>
            <p className="mt-1.5 truncate text-sm font-semibold text-slate-900">{value}</p>
          </article>
        ))}
      </section>

      {actionError && (
        <p
          className="mt-4 rounded-lg border border-rose-200 bg-rose-50 p-3 text-sm text-rose-800"
          role="alert"
        >
          {actionError}
        </p>
      )}
      {actionMessage && (
        <p
          className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 p-3 text-sm text-emerald-800"
          role="status"
        >
          {actionMessage}
        </p>
      )}

      {!analysis ? (
        <section className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-6">
          <h2 className="font-semibold text-amber-950">No ATS analysis exists</h2>
          <p className="mt-2 text-sm text-amber-900">
            Start analysis for this application. The backend queues processing
            and preserves the application for manual review.
          </p>
          <button
            className="mt-4 rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
            disabled={Boolean(busyAction)}
            onClick={() =>
              void runAction("ATS analysis requested.", () =>
                requestATSAnalysis(applicationId),
              )
            }
            type="button"
          >
            {busyAction || "Start ATS analysis"}
          </button>
        </section>
      ) : (
        <>
          {(analysis.manualReviewRequired ||
            analysis.processingStatus === "failed") && (
            <section className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-5">
              <h2 className="font-semibold text-amber-950">
                Manual recruiter review required
              </h2>
              <p className="mt-1 text-sm text-amber-900">
                {analysis.failureReason ||
                  "Review this application manually; the ATS result must not make an automated hiring decision."}
              </p>
            </section>
          )}

          <div className="mt-6 grid items-start gap-6 xl:grid-cols-[minmax(0,1fr)_20rem]">
            <div className="space-y-6">
              <section className="grid gap-5 rounded-2xl border border-blue-100 bg-gradient-to-br from-blue-950 to-blue-800 p-6 text-white sm:grid-cols-[1fr_auto] sm:items-center">
                <div>
                  <h2 className="text-lg font-semibold">
                    ATS score · Decision support only
                  </h2>
                  <p className="mt-2 text-sm text-blue-100">
                    Resume v{analysis.resumeVersion} · Job version{" "}
                    {analysis.jobVersion} · Analysis {formatDate(analysis.createdAt)}
                  </p>
                  {analysis.confidence && (
                    <p className="mt-2 text-sm text-blue-100">
                      Confidence: {analysis.confidence.label} (
                      {analysis.confidence.score}%)
                    </p>
                  )}
                  {analysis.automatedSummary && (
                    <p className="mt-4 text-sm leading-6 text-white">
                      {analysis.automatedSummary}
                    </p>
                  )}
                </div>
                <AtsScoreGauge score={score} size={144} />
              </section>

              {analysis.mandatoryRequirements.failed > 0 && (
                <section className="rounded-xl border border-rose-200 bg-rose-50 p-5">
                  <h2 className="font-semibold text-rose-950">
                    Mandatory criteria failed
                  </h2>
                  <ul className="mt-2 list-disc space-y-1 pl-5 text-sm text-rose-900">
                    {analysis.mandatoryRequirements.failures.map((failure) => (
                      <li key={failure}>{failure}</li>
                    ))}
                  </ul>
                </section>
              )}

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-lg font-semibold text-slate-950">
                  Scoring breakdown
                </h2>
                {analysis.categoryScores.length ? (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full min-w-[36rem] text-left text-sm">
                      <thead className="border-b text-xs uppercase text-slate-500">
                        <tr>
                          <th className="py-2">Category</th>
                          <th className="py-2">Weight</th>
                          <th className="py-2">Score</th>
                          <th className="py-2">Weighted</th>
                          <th className="py-2">Explanation</th>
                        </tr>
                      </thead>
                      <tbody>
                        {analysis.categoryScores.map((item) => (
                          <tr className="border-b last:border-0" key={item.category}>
                            <td className="py-3 font-medium">{item.name}</td>
                            <td className="py-3">{item.weight}%</td>
                            <td className="py-3">{item.score}%</td>
                            <td className="py-3">{item.weightedScore}%</td>
                            <td className="py-3 text-slate-600">
                              {item.explanation}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-slate-500">
                    Category scores are not available for this analysis.
                  </p>
                )}
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="text-lg font-semibold text-slate-950">
                  Requirement evidence
                </h2>
                {analysis.requirementEvidence.length ? (
                  <div className="mt-4 space-y-3">
                    {analysis.requirementEvidence.map((item, index) => (
                      <article
                        className="rounded-xl border border-slate-100 p-4"
                        key={`${item.category}-${item.requirement}-${index}`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <h3 className="font-medium text-slate-900">
                            {item.requirement}
                          </h3>
                          <StatusBadge
                            label={`${item.status}${item.mandatory ? " · mandatory" : ""}`}
                            tone={
                              item.status === "matched"
                                ? "success"
                                : item.status === "partial"
                                  ? "warning"
                                  : "danger"
                            }
                          />
                        </div>
                        <p className="mt-1 text-xs text-slate-500">
                          {item.category}
                        </p>
                        <p className="mt-2 text-sm text-slate-700">
                          {item.explanation}
                        </p>
                        {item.evidence.length > 0 && (
                          <ul className="mt-2 list-disc pl-5 text-sm text-slate-600">
                            {item.evidence.map((evidence) => (
                              <li key={evidence}>{evidence}</li>
                            ))}
                          </ul>
                        )}
                      </article>
                    ))}
                  </div>
                ) : (
                  <p className="mt-3 text-sm text-slate-500">
                    No requirement evidence is available.
                  </p>
                )}
              </section>

              {analysis.suggestedScreeningQuestions.length > 0 && (
                <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                  <h2 className="text-lg font-semibold text-slate-950">
                    Suggested screening questions
                  </h2>
                  <ol className="mt-3 list-decimal space-y-2 pl-5 text-sm text-slate-700">
                    {analysis.suggestedScreeningQuestions.map((question) => (
                      <li key={question}>{question}</li>
                    ))}
                  </ol>
                </section>
              )}

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <div>
                  <p className="text-xs font-bold uppercase tracking-wide text-blue-700">
                    Audit trail
                  </p>
                  <h2 className="mt-1 text-lg font-semibold text-slate-950">
                    ATS history timeline
                  </h2>
                </div>
                {history.length ? (
                  <ul className="mt-5">
                    {history.map((item, index) => (
                      <li className="relative flex gap-3 pb-5 last:pb-0" key={item._id}>
                        {index < history.length - 1 && (
                          <span
                            aria-hidden="true"
                            className="absolute left-[7px] top-4 h-[calc(100%-0.5rem)] w-px bg-slate-200"
                          />
                        )}
                        <span
                          aria-hidden="true"
                          className={`relative mt-1.5 size-4 shrink-0 rounded-full border-2 border-white ring-1 ${
                            item.processingStatus === "completed"
                              ? "bg-emerald-500 ring-emerald-200"
                              : item.processingStatus === "failed"
                                ? "bg-rose-500 ring-rose-200"
                                : "bg-amber-400 ring-amber-200"
                          }`}
                        />
                        <div className="min-w-0 flex-1 rounded-xl border border-slate-100 bg-slate-50/70 p-3">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="text-sm font-semibold text-slate-900">
                              Analysis run {item.runNumber ?? index + 1}
                            </p>
                            <StatusBadge
                              label={item.processingStatus}
                              tone={
                                item.processingStatus === "completed"
                                  ? "success"
                                  : item.processingStatus === "failed"
                                    ? "danger"
                                    : "info"
                              }
                            />
                          </div>
                          <p className="mt-1 text-xs text-slate-500">
                            {formatDate(item.createdAt)} · {labelForBand(item.scoreBand)}
                          </p>
                          <p className="mt-2 text-sm font-medium text-slate-800">
                            Score{" "}
                            {item.overallScore === undefined
                              ? "not available"
                              : `${Math.round(item.overallScore)}%`}
                          </p>
                          {item.failureReason && (
                            <p className="mt-1 text-xs text-rose-700">
                              {item.failureReason}
                            </p>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                ) : (
                  <p className="mt-3 text-sm text-slate-500">
                    No analysis history is available.
                  </p>
                )}
              </section>
            </div>

            <aside className="space-y-5">
              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-semibold text-slate-950">Recruiter review</h2>
                {analysis.recruiterAssessment && (
                  <p className="mt-2 text-sm text-slate-700">
                    Current decision: {analysis.recruiterAssessment.decision}
                    {analysis.recruiterAssessment.score !== undefined
                      ? ` · ${analysis.recruiterAssessment.score}%`
                      : ""}
                    <span className="mt-1 block text-slate-500">
                      {analysis.recruiterAssessment.reason}
                    </span>
                  </p>
                )}
                <form className="mt-4 space-y-3" onSubmit={saveAssessment}>
                  <label className="block text-sm font-medium text-slate-700">
                    Decision
                    <select
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                      onChange={(event) =>
                        setDecision(
                          event.currentTarget.value as typeof decision,
                        )
                      }
                      value={decision}
                    >
                      <option value="shortlist">Shortlist</option>
                      <option value="review">Review</option>
                      <option value="reject">Reject</option>
                    </select>
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    Optional review score
                    <input
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                      max={100}
                      min={0}
                      onChange={(event) =>
                        setAssessmentScore(event.currentTarget.value)
                      }
                      type="number"
                      value={assessmentScore}
                    />
                  </label>
                  <label className="block text-sm font-medium text-slate-700">
                    Reason
                    <textarea
                      className="mt-1 w-full rounded-lg border border-slate-300 px-3 py-2"
                      minLength={5}
                      onChange={(event) =>
                        setAssessmentReason(event.currentTarget.value)
                      }
                      required
                      rows={3}
                      value={assessmentReason}
                    />
                  </label>
                  <button
                    className="w-full rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    disabled={Boolean(busyAction)}
                    type="submit"
                  >
                    {busyAction || "Save recruiter decision"}
                  </button>
                </form>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-semibold text-slate-950">ATS actions</h2>
                {isPending ? (
                  <p
                    className="mt-3 rounded-lg bg-blue-50 px-3 py-2 text-sm text-blue-900"
                    role="status"
                  >
                    Analysis is {analysis.processingStatus}. Actions are
                    available when processing finishes.
                  </p>
                ) : (
                  <button
                    className="mt-3 w-full rounded-lg border border-slate-300 px-4 py-2 text-sm font-semibold text-slate-700 disabled:opacity-50"
                    disabled={Boolean(busyAction)}
                    onClick={() => {
                      const isRetry = analysis.processingStatus === "failed";
                      void runAction(
                        isRetry
                          ? "ATS retry requested."
                          : "ATS reprocessing requested.",
                        () =>
                          isRetry
                            ? retryATSAnalysis(applicationId)
                            : reprocessATSAnalysis(applicationId),
                      );
                    }}
                    type="button"
                  >
                    {busyAction ||
                      (analysis.processingStatus === "failed"
                        ? "Retry failed analysis"
                        : "Reprocess analysis")}
                  </button>
                )}
                <Link
                  className="mt-3 block text-center text-sm font-semibold text-blue-700"
                  href={`/admin/applications/${applicationId}`}
                >
                  Open application
                </Link>
              </section>

              <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
                <h2 className="font-semibold text-slate-950">
                  ATS recruiter notes
                </h2>
                <ul className="mt-3 space-y-3">
                  {analysis.recruiterNotes.length ? (
                    analysis.recruiterNotes.map((item, index) => (
                      <li
                        className="rounded-lg bg-slate-50 p-3 text-sm"
                        key={`${item.createdAt}-${index}`}
                      >
                        <p className="text-slate-800">{item.note}</p>
                        <p className="mt-1 text-xs text-slate-500">
                          {typeof item.recruiter === "string"
                            ? "Recruiter"
                            : item.recruiter.name ?? "Recruiter"}{" "}
                          · {formatDate(item.createdAt)}
                        </p>
                      </li>
                    ))
                  ) : (
                    <li className="rounded-lg bg-slate-50 p-3 text-sm text-slate-500">
                      No recruiter notes have been added.
                    </li>
                  )}
                </ul>
                <form className="mt-4 space-y-2" onSubmit={saveNote}>
                  <label
                    className="block text-sm font-medium text-slate-700"
                    htmlFor="ats-recruiter-note"
                  >
                    Add a note
                  </label>
                  <textarea
                    className="w-full rounded-lg border border-slate-300 px-3 py-2 text-sm"
                    id="ats-recruiter-note"
                    maxLength={2000}
                    onChange={(event) => setNote(event.currentTarget.value)}
                    required
                    rows={3}
                    value={note}
                  />
                  <button
                    className="w-full rounded-lg bg-blue-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50"
                    disabled={Boolean(busyAction)}
                    type="submit"
                  >
                    {busyAction || "Save note"}
                  </button>
                </form>
              </section>
            </aside>
          </div>
        </>
      )}
    </main>
  );
}
