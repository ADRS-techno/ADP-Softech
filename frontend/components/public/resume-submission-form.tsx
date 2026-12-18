"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import type { PublicJob } from "@/constants/public-content";
import {
  createPublicCandidate,
  fetchPublicJobById,
  fetchPublicJobs,
  PublicApiError,
  requestApplicationVerification,
  submitPublicApplication,
} from "@/services/public-api";

const maxResumeSize = 10 * 1024 * 1024; // 10 MB limit matching backend resumeUpload.middleware.ts
const allowedResumeExtension = /\.(pdf|doc|docx)$/i;
const allowedMimeTypes = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);

function isFileList(value: unknown): value is FileList {
  return (
    typeof value === "object" &&
    value !== null &&
    "length" in value &&
    typeof value.length === "number" &&
    "item" in value &&
    typeof value.item === "function"
  );
}

const resumeFileSchema = z
  .custom<FileList>(isFileList, {
    message: "Please select a resume file (PDF, DOC, or DOCX).",
  })
  .superRefine((files, context) => {
    const file = files.item(0);

    if (!file) {
      context.addIssue({
        code: "custom",
        message: "Please attach your resume (PDF, DOC, or DOCX).",
      });
      return;
    }

    const hasValidExtension = allowedResumeExtension.test(file.name);
    const hasValidMime = !file.type || allowedMimeTypes.has(file.type);
    if (!hasValidExtension || !hasValidMime) {
      context.addIssue({
        code: "custom",
        message: "Only PDF, DOC, and DOCX files are allowed.",
      });
    }

    if (file.size > maxResumeSize) {
      context.addIssue({
        code: "custom",
        message: "Resume file must be 10 MB or smaller.",
      });
    }
  });

const optionalExperienceSchema = z
  .string()
  .trim()
  .optional()
  .refine(
    (value) => {
      if (!value) return true;
      const parsed = Number(value);
      return Number.isFinite(parsed) && parsed >= 0 && parsed <= 50;
    },
    { message: "Enter a valid experience between 0 and 50 years." },
  );

const resumeSubmissionSchema = z
  .object({
    jobId: z
      .string()
      .trim()
      .min(1, "Job ID is required.")
      .regex(/^ADP-JD-\d+$/i, "Enter a valid Job ID (e.g. ADP-JD-1001)."),
    fullName: z
      .string()
      .trim()
      .min(2, "Full name must be at least 2 characters.")
      .max(100, "Full name must be 100 characters or fewer."),
    email: z
      .string()
      .trim()
      .email("Enter a valid email address.")
      .max(254, "Email address is too long."),
    mobileNumber: z
      .string()
      .trim()
      .min(10, "Mobile number must contain at least 10 digits.")
      .max(24, "Mobile number must be 24 characters or fewer.")
      .regex(
        /^[+()\d.\-\s]+$/,
        "Use only digits and standard phone symbols (e.g. +91 98765 43210).",
      ),
    currentLocation: z
      .string()
      .trim()
      .max(100, "Location must be 100 characters or fewer.")
      .optional(),
    totalExperience: optionalExperienceSchema,
    relevantExperience: optionalExperienceSchema,
    primarySkills: z
      .string()
      .trim()
      .max(400, "Skills must be 400 characters or fewer.")
      .optional(),
    noticePeriod: z.string().trim().max(100).optional(),
    resume: resumeFileSchema,
    consent: z.boolean().refine((accepted) => accepted === true, {
      message: "You must consent to data processing and client sharing.",
    }),
  })
  .superRefine((values, context) => {
    if (
      values.totalExperience &&
      values.relevantExperience &&
      Number(values.relevantExperience) > Number(values.totalExperience)
    ) {
      context.addIssue({
        code: "custom",
        message: "Relevant experience cannot exceed total experience.",
        path: ["relevantExperience"],
      });
    }
  });

type ResumeSubmissionValues = z.infer<typeof resumeSubmissionSchema>;

interface PendingOtpStep {
  candidateId: string;
  jobId: string;
  jobTitle: string;
  email: string;
  resumeFile: File;
}

interface SubmissionConfirmation {
  applicationId: string;
  jobId: string;
  jobTitle: string;
  appliedAt: string;
  resubmitted?: boolean;
  notificationFailed?: boolean;
}

const inputClasses =
  "mt-2 w-full rounded-xl border border-[#DCE8ED] bg-white px-3.5 py-2.5 text-sm text-[#152B38] outline-none transition placeholder:text-[#607D8B]/60 focus:border-[oklch(39.8%_0.07_227.392)] focus:ring-2 focus:ring-[#DCEFF5]";

function FieldError({ message, id }: { message?: string; id: string }) {
  if (!message) return null;

  return (
    <p className="mt-1.5 text-xs font-semibold text-rose-600" id={id} role="alert">
      {message}
    </p>
  );
}

function formatFriendlyError(error: unknown): string {
  if (error instanceof PublicApiError) {
    if (error.status === 429) {
      return "Too many requests. Please wait a minute and try again.";
    }
    if (error.errors && error.errors.length > 0) {
      return error.errors.join(" ");
    }
    return error.message;
  }
  return "An unexpected network error occurred. Please try again.";
}

export function ResumeSubmissionForm() {
  const searchParams = useSearchParams();
  const selectedJobId = searchParams.get("jobId") ?? "";
  const selectedJobTitle = searchParams.get("jobTitle") ?? "";

  const [enteredJobId, setEnteredJobId] = useState(selectedJobId);
  const [matchedJob, setMatchedJob] = useState<PublicJob | null>(null);
  const [isLookingUpJob, setIsLookingUpJob] = useState(false);
  const [jobLookupError, setJobLookupError] = useState<string | null>(null);
  const [suggestedJobs, setSuggestedJobs] = useState<PublicJob[]>([]);

  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pendingOtp, setPendingOtp] = useState<PendingOtpStep | null>(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [otpError, setOtpError] = useState<string | null>(null);
  const [otpStatusMessage, setOtpStatusMessage] = useState<string | null>(null);
  const [isVerifyingOtp, setIsVerifyingOtp] = useState(false);
  const [isResendingOtp, setIsResendingOtp] = useState(false);

  const [submittedApplication, setSubmittedApplication] =
    useState<SubmissionConfirmation | null>(null);

  const {
    register,
    handleSubmit,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<ResumeSubmissionValues>({
    resolver: zodResolver(resumeSubmissionSchema),
    mode: "onBlur",
    defaultValues: {
      jobId: selectedJobId,
      fullName: "",
      email: "",
      mobileNumber: "",
      currentLocation: "",
      primarySkills: "",
      noticePeriod: "",
      consent: false,
    },
  });

  // Load up to 3 active published jobs for quick-select helper
  useEffect(() => {
    let active = true;
    fetchPublicJobs({ limit: 3 })
      .then((result) => {
        if (active) setSuggestedJobs(result.jobs);
      })
      .catch(() => {
        // Non-blocking helper; main job lookup handles validation
      });
    return () => {
      active = false;
    };
  }, []);

  // Validate entered Job ID against live backend
  useEffect(() => {
    const trimmed = enteredJobId.trim();
    const isValidFormat = Boolean(trimmed) && /^ADP-JD-\d+$/i.test(trimmed);

    let cancelled = false;
    const timer = window.setTimeout(async () => {
      if (!isValidFormat) {
        if (!cancelled) {
          setMatchedJob(null);
          setJobLookupError(null);
        }
        return;
      }

      setIsLookingUpJob(true);
      setJobLookupError(null);
      try {
        const job = await fetchPublicJobById(trimmed);
        if (!cancelled) {
          setMatchedJob(job);
        }
      } catch (error) {
        if (!cancelled) {
          setMatchedJob(null);
          if (error instanceof PublicApiError && (error.status === 404 || error.status === 400)) {
            setJobLookupError("This Job ID is invalid, closed, expired, or no longer accepting applications.");
          } else {
            setJobLookupError("Unable to verify Job ID right now. Please try again.");
          }
        }
      } finally {
        if (!cancelled) {
          setIsLookingUpJob(false);
        }
      }
    }, isValidFormat ? 300 : 0);

    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [enteredJobId]);

  async function onStartVerification(values: ResumeSubmissionValues) {
    setSubmitError(null);
    const normalizedJobId = values.jobId.trim().toUpperCase();
    const resumeFile = values.resume.item(0);

    if (!resumeFile) {
      setSubmitError("Please attach your resume (PDF, DOC, or DOCX).");
      return;
    }

    try {
      // 1. Verify live job is active & published
      const liveJob =
        matchedJob && matchedJob.jobId.toUpperCase() === normalizedJobId
          ? matchedJob
          : await fetchPublicJobById(normalizedJobId);
      setMatchedJob(liveJob);

      // 2. Stage candidate intake
      const candidateId = await createPublicCandidate({
        fullName: values.fullName.trim(),
        email: values.email.trim(),
        mobileNumber: values.mobileNumber.trim(),
        consent: true,
        clientSharingConsent: true,
        ...(values.currentLocation?.trim()
          ? { currentLocation: values.currentLocation.trim() }
          : {}),
        ...(values.totalExperience
          ? { totalExperience: Number(values.totalExperience) }
          : {}),
        ...(values.relevantExperience
          ? { relevantExperience: Number(values.relevantExperience) }
          : {}),
        ...(values.primarySkills?.trim()
          ? { primarySkills: values.primarySkills.trim() }
          : {}),
        ...(values.noticePeriod?.trim()
          ? { currentNoticePeriod: values.noticePeriod.trim() }
          : {}),
      });

      // 3. Request email verification code
      await requestApplicationVerification(candidateId, liveJob.jobId);

      setPendingOtp({
        candidateId,
        jobId: liveJob.jobId,
        jobTitle: liveJob.title,
        email: values.email.trim(),
        resumeFile,
      });
      setVerificationCode("");
      setOtpError(null);
      setOtpStatusMessage(
        `A 6-digit verification code has been sent to ${values.email.trim()}.`,
      );
    } catch (error) {
      if (error instanceof PublicApiError && error.status === 404) {
        setSubmitError("This Job ID is invalid, closed, or no longer accepting applications.");
      } else {
        setSubmitError(formatFriendlyError(error));
      }
    }
  }

  async function onConfirmOtpAndSubmit(event: React.FormEvent) {
    event.preventDefault();
    if (!pendingOtp) return;

    const trimmedCode = verificationCode.trim();
    if (!/^\d{6}$/.test(trimmedCode)) {
      setOtpError("Please enter the 6-digit verification code sent to your email.");
      return;
    }

    setIsVerifyingOtp(true);
    setOtpError(null);

    try {
      const formData = new FormData();
      formData.append("candidateId", pendingOtp.candidateId);
      formData.append("jobId", pendingOtp.jobId);
      formData.append("verificationCode", trimmedCode);
      formData.append("resume", pendingOtp.resumeFile);

      const response = await submitPublicApplication(formData);
      setSubmittedApplication({
        applicationId: response.application.applicationId,
        jobId: response.application.jobId,
        jobTitle: response.application.jobTitle || pendingOtp.jobTitle,
        appliedAt: response.application.appliedAt,
        resubmitted: response.resubmitted,
        notificationFailed:
          response.notificationStatus?.candidateAcknowledgement === "failed" ||
          response.notificationStatus?.internalNotification === "failed",
      });
      setPendingOtp(null);
    } catch (error) {
      setOtpError(formatFriendlyError(error));
    } finally {
      setIsVerifyingOtp(false);
    }
  }

  async function onResendOtp() {
    if (!pendingOtp) return;
    setIsResendingOtp(true);
    setOtpError(null);
    setOtpStatusMessage(null);
    try {
      await requestApplicationVerification(pendingOtp.candidateId, pendingOtp.jobId);
      setOtpStatusMessage(
        `If eligible, a new verification code has been sent to ${pendingOtp.email}.`,
      );
    } catch (error) {
      setOtpError(formatFriendlyError(error));
    } finally {
      setIsResendingOtp(false);
    }
  }

  if (submittedApplication) {
    const formattedDate = submittedApplication.appliedAt
      ? new Date(submittedApplication.appliedAt).toLocaleString("en-IN", {
          dateStyle: "medium",
          timeStyle: "short",
        })
      : new Date().toLocaleString("en-IN", {
          dateStyle: "medium",
          timeStyle: "short",
        });

    return (
      <section
        aria-labelledby="application-confirmation-heading"
        className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 sm:p-8"
      >
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">
          {submittedApplication.resubmitted
            ? "Application updated"
            : "Application received"}
        </p>
        <h2
          className="mt-3 text-2xl font-semibold text-slate-950"
          id="application-confirmation-heading"
        >
          Thank you for your submission.
        </h2>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl bg-white p-4">
            <dt className="text-xs font-semibold uppercase text-slate-500">
              Application ID
            </dt>
            <dd className="mt-2 font-semibold text-slate-950">
              {submittedApplication.applicationId}
            </dd>
          </div>
          <div className="rounded-xl bg-white p-4">
            <dt className="text-xs font-semibold uppercase text-slate-500">
              Job ID
            </dt>
            <dd className="mt-2 font-semibold text-slate-950">
              {submittedApplication.jobId}
            </dd>
          </div>
          <div className="rounded-xl bg-white p-4">
            <dt className="text-xs font-semibold uppercase text-slate-500">
              Position
            </dt>
            <dd className="mt-2 font-semibold text-slate-950">
              {submittedApplication.jobTitle}
            </dd>
          </div>
          <div className="rounded-xl bg-white p-4">
            <dt className="text-xs font-semibold uppercase text-slate-500">
              Submitted On
            </dt>
            <dd className="mt-2 font-semibold text-slate-950">{formattedDate}</dd>
          </div>
        </dl>
        {submittedApplication.notificationFailed && (
          <p
            className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900"
            role="status"
          >
            Your application was received, but one or more email notifications could not
            be delivered. The recruitment team can still access your application.
          </p>
        )}
        <p className="mt-5 text-sm leading-6 text-slate-700">
          Your application has been received and is subject to review by ADP Softech&apos;s
          recruitment team. This confirmation does not promise an interview or selection.
        </p>
        <div className="mt-6">
          <Link
            href="/careers"
            className="inline-flex items-center rounded-full bg-[oklch(39.8%_0.07_227.392)] px-6 py-2.5 text-xs sm:text-sm font-semibold text-white transition hover:bg-[#07394B]"
          >
            Browse more openings →
          </Link>
        </div>
      </section>
    );
  }

  if (pendingOtp) {
    return (
      <form className="space-y-6" onSubmit={onConfirmOtpAndSubmit} noValidate>
        <div>
          <p className="text-xs font-bold uppercase tracking-wider text-[#17647B]">
            Step 2 of 2 • Email Verification
          </p>
          <h2 className="mt-2 text-xl sm:text-2xl font-bold text-[#152B38]">
            Enter Verification Code
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#4F6A78]">
            A 6-digit verification code has been sent to{" "}
            <span className="font-semibold text-[#152B38]">{pendingOtp.email}</span>{" "}
            for <span className="font-semibold text-[#152B38]">{pendingOtp.jobId}</span>{" "}
            ({pendingOtp.jobTitle}). Enter the code below to submit your application and resume.
          </p>
        </div>

        {otpStatusMessage && (
          <div className="rounded-xl border border-[#BCE0EC] bg-[#F1F8FB] p-3.5 text-xs sm:text-sm text-[#07394B]">
            {otpStatusMessage}
          </div>
        )}

        {otpError && (
          <div
            role="alert"
            className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-xs sm:text-sm font-medium text-rose-700"
          >
            {otpError}
          </div>
        )}

        <div>
          <label
            htmlFor="otp-verification-code"
            className="block text-xs font-bold uppercase tracking-wider text-[#152B38]"
          >
            6-Digit Verification Code <span className="text-rose-600">*</span>
          </label>
          <input
            id="otp-verification-code"
            type="text"
            inputMode="numeric"
            maxLength={6}
            autoComplete="one-time-code"
            placeholder="e.g. 123456"
            value={verificationCode}
            onChange={(e) => setVerificationCode(e.target.value.replace(/\D/g, ""))}
            className={`${inputClasses} max-w-xs font-mono text-base tracking-widest`}
          />
        </div>

        <div className="flex flex-wrap items-center gap-3 pt-4 border-t border-[#DCE8ED]">
          <button
            type="submit"
            disabled={isVerifyingOtp}
            className="inline-flex items-center justify-center rounded-full bg-[oklch(39.8%_0.07_227.392)] px-7 py-3 text-sm font-semibold text-white shadow-md transition hover:bg-[#07394B] disabled:cursor-not-allowed disabled:opacity-60"
          >
            {isVerifyingOtp ? "Submitting Application..." : "Verify & Submit Application →"}
          </button>

          <button
            type="button"
            disabled={isResendingOtp || isVerifyingOtp}
            onClick={() => void onResendOtp()}
            className="rounded-full border border-[#DCE8ED] bg-white px-5 py-3 text-xs sm:text-sm font-semibold text-[#152B38] transition hover:bg-[#F1F8FB] disabled:opacity-60"
          >
            {isResendingOtp ? "Sending..." : "Resend Code"}
          </button>

          <button
            type="button"
            disabled={isVerifyingOtp}
            onClick={() => {
              setPendingOtp(null);
              setOtpError(null);
            }}
            className="text-xs font-semibold text-[#4F6A78] underline hover:text-[#152B38]"
          >
            Edit Details
          </button>
        </div>
      </form>
    );
  }

  return (
    <form
      className="space-y-6"
      noValidate
      onSubmit={handleSubmit(onStartVerification)}
    >
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-[#152B38]">
          Candidate Information
        </h2>
        {selectedJobId && !matchedJob && !jobLookupError && (
          <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">
              Selected job
            </p>
            <p className="mt-1 font-semibold text-slate-950">
              {selectedJobTitle ? `${selectedJobTitle} (verifying details...)` : "Verifying position details..."}
            </p>
            <p className="mt-1 text-sm text-slate-600">Job ID: {selectedJobId}</p>
          </div>
        )}
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Complete your details below and upload your resume. A 6-digit verification code
          will be emailed to confirm your address before final submission.
        </p>
      </div>

      {submitError && (
        <div
          role="alert"
          className="rounded-xl border border-rose-200 bg-rose-50 p-4 text-xs sm:text-sm font-medium text-rose-700"
        >
          {submitError}
        </div>
      )}

      {/* Selected Job Card Preview */}
      {isLookingUpJob ? (
        <div className="rounded-2xl border border-[#DCE8ED] bg-[#F1F8FB] p-4 text-xs text-[#4F6A78]">
          Verifying Job ID...
        </div>
      ) : jobLookupError ? (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-4 text-xs font-medium text-rose-700"
        >
          {jobLookupError}
        </div>
      ) : matchedJob ? (
        <div className="rounded-2xl border border-[oklch(39.8%_0.07_227.392)]/40 bg-[#DCEFF5]/50 p-4 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[oklch(39.8%_0.07_227.392)] px-2.5 py-0.5 text-[10px] font-bold text-white">
                {matchedJob.jobId}
              </span>
              <span className="text-xs font-semibold text-[#07394B]">
                {matchedJob.department}
              </span>
            </div>
            <h3 className="mt-1.5 text-base font-bold text-[#152B38]">
              {matchedJob.title}
            </h3>
            <p className="text-xs text-[#4F6A78]">
              {matchedJob.location} • {matchedJob.workMode} • {matchedJob.experience}
            </p>
          </div>
          <Link
            href={`/careers/${encodeURIComponent(matchedJob.jobId)}`}
            className="text-xs font-semibold text-[oklch(39.8%_0.07_227.392)] underline hover:text-[#07394B]"
          >
            View JD
          </Link>
        </div>
      ) : (
        <div className="rounded-2xl border border-[#DCE8ED] bg-[#F1F8FB] p-4 text-xs text-[#4F6A78]">
          <p className="font-semibold text-[#152B38]">Need a Job ID?</p>
          <p className="mt-1">
            You can browse published openings on our{" "}
            <Link
              href="/careers"
              className="text-[oklch(39.8%_0.07_227.392)] underline font-bold"
            >
              Careers Page
            </Link>{" "}
            and click &quot;Apply Now&quot;
            {suggestedJobs.length > 0 ? ", or select one of:" : "."}{" "}
            {suggestedJobs.map((j, i) => (
              <button
                key={j.jobId}
                type="button"
                onClick={() => {
                  setValue("jobId", j.jobId, { shouldValidate: true });
                  setEnteredJobId(j.jobId);
                }}
                className="font-mono font-bold text-[#07394B] underline mx-1"
              >
                {j.jobId}
                {i < suggestedJobs.length - 1 ? "," : ""}
              </button>
            ))}
          </p>
        </div>
      )}

      {/* Form Fields Grid */}
      <div className="grid gap-5 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
            Job ID <span className="text-rose-600">*</span>
          </label>
          <input
            {...register("jobId", {
              onChange: (e) => setEnteredJobId(e.target.value),
            })}
            aria-describedby={errors.jobId ? "job-id-error" : undefined}
            aria-invalid={Boolean(errors.jobId)}
            autoComplete="off"
            className={inputClasses}
            placeholder="e.g. ADP-JD-1001"
          />
          <FieldError id="job-id-error" message={errors.jobId?.message} />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
            Full Name <span className="text-rose-600">*</span>
          </label>
          <input
            {...register("fullName")}
            aria-describedby={errors.fullName ? "full-name-error" : undefined}
            aria-invalid={Boolean(errors.fullName)}
            autoComplete="name"
            className={inputClasses}
            placeholder="Enter your full name"
          />
          <FieldError id="full-name-error" message={errors.fullName?.message} />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
            Email Address <span className="text-rose-600">*</span>
          </label>
          <input
            {...register("email")}
            aria-describedby={errors.email ? "email-error" : undefined}
            aria-invalid={Boolean(errors.email)}
            autoComplete="email"
            className={inputClasses}
            placeholder="you@example.com"
            type="email"
          />
          <FieldError id="email-error" message={errors.email?.message} />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
            Mobile Number <span className="text-rose-600">*</span>
          </label>
          <input
            {...register("mobileNumber")}
            aria-describedby={errors.mobileNumber ? "mobile-error" : undefined}
            aria-invalid={Boolean(errors.mobileNumber)}
            autoComplete="tel"
            className={inputClasses}
            placeholder="+91 98765 43210"
            type="tel"
          />
          <FieldError id="mobile-error" message={errors.mobileNumber?.message} />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
            Current City &amp; Country
          </label>
          <input
            {...register("currentLocation")}
            aria-describedby={errors.currentLocation ? "location-error" : undefined}
            aria-invalid={Boolean(errors.currentLocation)}
            autoComplete="address-level2"
            className={inputClasses}
            placeholder="e.g. Bengaluru, India"
          />
          <FieldError id="location-error" message={errors.currentLocation?.message} />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
            Current / Notice Period
          </label>
          <select
            {...register("noticePeriod")}
            aria-describedby={errors.noticePeriod ? "notice-period-error" : undefined}
            aria-invalid={Boolean(errors.noticePeriod)}
            className={inputClasses}
          >
            <option value="">Select notice period (optional)</option>
            <option value="Immediate / Serving Notice">Immediate / Serving Notice</option>
            <option value="15 Days">15 Days</option>
            <option value="30 Days">30 Days</option>
            <option value="60 Days">60 Days</option>
            <option value="90 Days">90 Days</option>
          </select>
          <FieldError id="notice-period-error" message={errors.noticePeriod?.message} />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
            Total Experience (Years)
          </label>
          <input
            {...register("totalExperience")}
            aria-describedby={errors.totalExperience ? "total-experience-error" : undefined}
            aria-invalid={Boolean(errors.totalExperience)}
            className={inputClasses}
            max={50}
            min={0}
            placeholder="e.g. 5"
            step="0.5"
            type="number"
          />
          <FieldError id="total-experience-error" message={errors.totalExperience?.message} />
        </div>

        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
            Relevant Experience (Years)
          </label>
          <input
            {...register("relevantExperience")}
            aria-describedby={
              errors.relevantExperience ? "relevant-experience-error" : undefined
            }
            aria-invalid={Boolean(errors.relevantExperience)}
            className={inputClasses}
            max={50}
            min={0}
            placeholder="e.g. 3.5"
            step="0.5"
            type="number"
          />
          <FieldError
            id="relevant-experience-error"
            message={errors.relevantExperience?.message}
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
          Primary Skills &amp; Tech Stack
        </label>
        <textarea
          {...register("primarySkills")}
          aria-describedby={errors.primarySkills ? "primary-skills-error" : undefined}
          aria-invalid={Boolean(errors.primarySkills)}
          className={`${inputClasses} min-h-24 resize-y`}
          placeholder="e.g. React, Next.js, TypeScript, Node.js, AWS, PostgreSQL"
          rows={3}
        />
        <FieldError id="primary-skills-error" message={errors.primarySkills?.message} />
      </div>

      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
          Resume Upload (PDF, DOC, DOCX) <span className="text-rose-600">*</span>
        </label>
        <input
          {...register("resume")}
          accept=".pdf,.doc,.docx"
          aria-describedby={errors.resume ? "resume-error" : "resume-help"}
          aria-invalid={Boolean(errors.resume)}
          className="mt-2 block w-full rounded-xl border border-[#DCE8ED] bg-white text-sm text-[#4F6A78] file:mr-4 file:border-0 file:bg-[#DCEFF5] file:px-4 file:py-2.5 file:font-semibold file:text-[#07394B] hover:file:bg-[#14B8C4]/20"
          type="file"
        />
        <p className="mt-1.5 text-xs text-[#607D8B]" id="resume-help">
          Accepted formats: PDF, DOC, DOCX. Maximum file size: 10 MB.
        </p>
        <FieldError id="resume-error" message={errors.resume?.message} />
      </div>

      <div>
        <label className="flex items-start gap-3 text-xs leading-5 text-[#3E5866]">
          <input
            {...register("consent")}
            aria-describedby={errors.consent ? "consent-error" : undefined}
            aria-invalid={Boolean(errors.consent)}
            className="mt-0.5 size-4 rounded border-[#DCE8ED] text-[oklch(39.8%_0.07_227.392)] focus:ring-[oklch(39.8%_0.07_227.392)]"
            type="checkbox"
          />
          <span>
            I acknowledge that I have read ADP Softech&apos;s Privacy Policy and consent to the
            processing of my personal and professional information for recruitment purposes,
            including potential sharing with relevant hiring clients for matching positions.
          </span>
        </label>
        <FieldError id="consent-error" message={errors.consent?.message} />
      </div>

      <div className="pt-4 border-t border-[#DCE8ED]">
        <button
          className="inline-flex w-full items-center justify-center rounded-full bg-[oklch(39.8%_0.07_227.392)] px-8 py-3.5 text-sm font-semibold text-white shadow-md transition hover:bg-[#07394B] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? "Sending Verification Code..." : "Continue & Verify Email →"}
        </button>
      </div>
    </form>
  );
}
