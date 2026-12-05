"use client";

import { zodResolver } from "@hookform/resolvers/zod";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import { useEffect, useState, type FormEvent } from "react";
import { useForm } from "react-hook-form";
import { z } from "zod";
import type { PublicJob } from "@/constants/public-content";
import { getPublishedJob } from "@/services/public-jobs.service";
import {
  createPublicCandidate,
  requestApplicationVerification,
  submitPublicApplication,
} from "@/services/public-application.service";

const maxResumeSize = 10 * 1024 * 1024; // 10 MB limit per DOCX
const allowedResumeExtension = /\.(pdf|doc|docx)$/i;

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
        message: "Please choose a resume file.",
      });
      return;
    }

    if (!allowedResumeExtension.test(file.name)) {
      context.addIssue({
        code: "custom",
        message: "Invalid file format. Upload a PDF, DOC, or DOCX document.",
      });
    }

    if (file.size > maxResumeSize) {
      context.addIssue({
        code: "custom",
        message: "Resume file must be 10 MB or smaller.",
      });
    }
  });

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
      .min(10, "Enter a valid mobile number with country code.")
      .max(24, "Mobile number must be 24 characters or fewer.")
      .regex(/^[+()\d.\-\s]+$/, "Use only digits and standard phone symbols (e.g. +91 98765 43210)."),
    currentLocation: z
      .string()
      .trim()
      .min(2, "Enter your current city and country.")
      .max(100, "Location must be 100 characters or fewer."),
    totalExperience: z
      .number({ error: "Enter your total experience in years." })
      .min(0, "Experience cannot be less than 0.")
      .max(50, "Enter a valid experience up to 50 years."),
    relevantExperience: z.number().min(0).max(50).optional(),
    primarySkills: z
      .string()
      .trim()
      .min(2, "Enter primary skills and technologies.")
      .max(400, "Skills must be 400 characters or fewer."),
    noticePeriod: z.string().min(1, "Select your current notice period or availability."),
    resume: resumeFileSchema,
    consent: z.boolean().refine((accepted) => accepted === true, {
      message: "You must consent to data processing for recruitment purposes.",
    }),
  })
  .superRefine((values, context) => {
    if (
      values.relevantExperience !== undefined &&
      values.relevantExperience > values.totalExperience
    ) {
      context.addIssue({
        code: "custom",
        message: "Relevant experience cannot exceed total experience.",
        path: ["relevantExperience"],
      });
    }
  });

type ResumeSubmissionValues = z.infer<typeof resumeSubmissionSchema>;

interface SubmissionConfirmationData {
  applicationId: string;
  jobId: string;
  jobTitle: string;
  appliedAt: string;
  notificationStatus?: {
    candidateAcknowledgement: "sent" | "disabled" | "failed";
    internalNotification: "sent" | "disabled" | "failed";
  };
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

export function ResumeSubmissionForm() {
  const searchParams = useSearchParams();
  const selectedJobId = searchParams.get("jobId") ?? "";
  const [enteredJobId, setEnteredJobId] = useState(selectedJobId);
  const [jobLookup, setJobLookup] = useState<{
    jobId: string;
    job: PublicJob | null;
    error: string;
  }>({ jobId: "", job: null, error: "" });
  const normalizedJobId = enteredJobId.trim();
  const lookupIsCurrent = jobLookup.jobId === normalizedJobId;
  const matchedJob = lookupIsCurrent ? jobLookup.job : null;
  const jobLookupError = lookupIsCurrent ? jobLookup.error : "";
  const isLookingUpJob = Boolean(normalizedJobId) && !lookupIsCurrent;
  const [validationMessage, setValidationMessage] = useState("");
  const [candidateId, setCandidateId] = useState("");
  const [applicationJobId, setApplicationJobId] = useState("");
  const [selectedResumeFile, setSelectedResumeFile] = useState<File | null>(null);
  const [verificationCode, setVerificationCode] = useState("");
  const [verificationRequested, setVerificationRequested] = useState(false);
  const [isSubmittingVerification, setIsSubmittingVerification] = useState(false);
  const [submittedApplication, setSubmittedApplication] =
    useState<SubmissionConfirmationData | null>(null);
  const {
    register,
    handleSubmit,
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

  useEffect(() => {
    const jobId = enteredJobId.trim();
    if (!jobId) return;

    let cancelled = false;
    const timeout = window.setTimeout(() => {
      getPublishedJob(jobId)
        .then((job) => {
          if (!cancelled) setJobLookup({ jobId, job, error: "" });
        })
        .catch((cause: unknown) => {
          if (!cancelled) {
            setJobLookup({
              jobId,
              job: null,
              error:
                cause instanceof Error ? cause.message : "Unable to validate this Job ID.",
            });
          }
        });
    }, 300);

    return () => {
      cancelled = true;
      window.clearTimeout(timeout);
    };
  }, [enteredJobId]);

  async function onValidForm(values: ResumeSubmissionValues) {
    setValidationMessage("");
    try {
      const job = await getPublishedJob(values.jobId.trim());
      if (!job) {
        setValidationMessage(
          "This Job ID is invalid, closed, unpublished, or no longer accepting applications.",
        );
        return;
      }

      const resume = values.resume.item(0);
      if (!resume) {
        setValidationMessage("Select a resume file before continuing.");
        return;
      }

      setSelectedResumeFile(resume);
      setApplicationJobId(job.jobId);
      if (candidateId) {
        await requestApplicationVerification(candidateId, job.jobId);
        setVerificationRequested(true);
        return;
      }

      const newCandidateId = await createPublicCandidate({
        fullName: values.fullName,
        email: values.email,
        mobileNumber: values.mobileNumber,
        consent: true,
        clientSharingConsent: true,
        currentLocation: values.currentLocation,
        totalExperience: values.totalExperience,
        ...(values.relevantExperience !== undefined
          ? { relevantExperience: values.relevantExperience }
          : {}),
        primarySkills: values.primarySkills,
        currentNoticePeriod: values.noticePeriod,
      });
      setCandidateId(newCandidateId);
      await requestApplicationVerification(newCandidateId, job.jobId);
      setVerificationRequested(true);
    } catch (error) {
      setValidationMessage(
        error instanceof Error ? error.message : "Unable to start your application. Please try again.",
      );
    }
  }

  async function onSubmitVerification(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!/^\d{6}$/.test(verificationCode)) {
      setValidationMessage("Enter the six-digit verification code.");
      return;
    }

    if (!selectedResumeFile || !applicationJobId || !candidateId) {
      setValidationMessage("Select a resume file before continuing.");
      return;
    }

    setIsSubmittingVerification(true);
    setValidationMessage("");
    try {
      const application = await submitPublicApplication({
        candidateId,
        jobId: applicationJobId,
        verificationCode,
        resume: selectedResumeFile,
      });
      setSubmittedApplication(application);
    } catch (error) {
      setValidationMessage(
        error instanceof Error ? error.message : "Unable to submit your application. Please try again.",
      );
    } finally {
      setIsSubmittingVerification(false);
    }
  }

  return (
    <>
    {submittedApplication ? (
      <section aria-labelledby="application-confirmation-heading" className="rounded-2xl border border-emerald-200 bg-emerald-50 p-6 sm:p-8">
        <p className="text-sm font-semibold uppercase tracking-wide text-emerald-700">Application received</p>
        <h2 className="mt-3 text-2xl font-semibold text-slate-950" id="application-confirmation-heading">Thank you for your submission.</h2>
        <dl className="mt-6 grid gap-4 sm:grid-cols-2">
          <div className="rounded-xl bg-white p-4"><dt className="text-xs font-semibold uppercase text-slate-500">Application ID</dt><dd className="mt-2 font-semibold text-slate-950">{submittedApplication.applicationId}</dd></div>
          <div className="rounded-xl bg-white p-4"><dt className="text-xs font-semibold uppercase text-slate-500">Job ID</dt><dd className="mt-2 font-semibold text-slate-950">{submittedApplication.jobId}</dd></div>
          <div className="rounded-xl bg-white p-4"><dt className="text-xs font-semibold uppercase text-slate-500">Position</dt><dd className="mt-2 font-semibold text-slate-950">{submittedApplication.jobTitle}</dd></div>
          <div className="rounded-xl bg-white p-4"><dt className="text-xs font-semibold uppercase text-slate-500">Submitted</dt><dd className="mt-2 font-semibold text-slate-950">{new Date(submittedApplication.appliedAt).toLocaleString()}</dd></div>
        </dl>
        {(submittedApplication.notificationStatus?.candidateAcknowledgement === "failed" ||
          submittedApplication.notificationStatus?.internalNotification === "failed") && (
          <p className="mt-4 rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900" role="status">
            Your application was received, but one or more email notifications could not be delivered. The recruitment team can still access your application.
          </p>
        )}
        <p className="mt-5 text-sm leading-6 text-slate-700">Your application has been received and is subject to review. This confirmation does not promise an interview or selection.</p>
      </section>
    ) : verificationRequested ? (
      <section className="rounded-2xl border border-blue-100 bg-blue-50 p-6 sm:p-8">
        <h2 className="text-xl font-semibold text-slate-950">Verify your email</h2>
        <p className="mt-2 text-sm leading-6 text-slate-700">
          If eligible, a six-digit verification code was sent to the email address you entered. The code expires after 10 minutes.
        </p>
        <form className="mt-6 space-y-4" onSubmit={onSubmitVerification}>
          <label className="block text-sm font-medium text-slate-700" htmlFor="application-verification-code">
            Verification code
            <input
              autoComplete="one-time-code"
              className={inputClasses}
              id="application-verification-code"
              inputMode="numeric"
              maxLength={6}
              onChange={(event) => setVerificationCode(event.currentTarget.value.replace(/\D/g, ""))}
              pattern="[0-9]{6}"
              required
              value={verificationCode}
            />
          </label>
          {validationMessage && <p className="text-sm text-rose-700" role="alert">{validationMessage}</p>}
          <button
            className="rounded-full bg-[oklch(39.8%_0.07_227.392)] px-8 py-3.5 text-sm font-semibold text-white disabled:opacity-60"
            disabled={isSubmittingVerification}
            type="submit"
          >
            {isSubmittingVerification ? "Submitting…" : "Verify and submit application"}
          </button>
        </form>
      </section>
    ) : (
    <form
      className="space-y-6"
      noValidate
      onSubmit={handleSubmit(onValidForm)}
    >
      <div>
        <h2 className="text-xl sm:text-2xl font-bold text-[#152B38]">
          Candidate Information
        </h2>
        {selectedJobId && (
          <div className="mt-4 rounded-xl border border-blue-100 bg-blue-50 p-4">
            <p className="text-xs font-semibold uppercase tracking-wide text-blue-700">Selected job</p>
            <p className="mt-1 font-semibold text-slate-950">{matchedJob?.title || "Published position"}</p>
            <p className="mt-1 text-sm text-slate-600">Job ID: {selectedJobId}</p>
          </div>
        )}
        <p className="mt-2 text-sm leading-6 text-slate-600">
          Complete each field below. Verify your email address to submit your application.
        </p>
      </div>

      {/* Selected Job Card Preview */}
      {matchedJob ? (
        <div className="rounded-2xl border border-[oklch(39.8%_0.07_227.392)]/40 bg-[#DCEFF5]/50 p-4 flex items-start justify-between gap-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="rounded-full bg-[oklch(39.8%_0.07_227.392)] px-2.5 py-0.5 text-[10px] font-bold text-white">
                {matchedJob.jobId}
              </span>
              <span className="text-xs font-semibold text-[#07394B]">
                {matchedJob.department || matchedJob.employmentType}
              </span>
            </div>
            <h3 className="mt-1.5 text-base font-bold text-[#152B38]">
              {matchedJob.title}
            </h3>
            <p className="text-xs text-[#4F6A78]">
              {matchedJob.location} • {matchedJob.workMode} • {matchedJob.experienceRange}
            </p>
          </div>
          <Link
            href={`/careers/${matchedJob.jobId}`}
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
            <Link href="/careers" className="text-[oklch(39.8%_0.07_227.392)] underline font-bold">
              Careers Page
              </Link>{" "}
              and click &quot;Apply Now&quot;.
          </p>
          {jobLookupError && <p className="mt-2 text-rose-700" role="alert">{jobLookupError}</p>}
          {enteredJobId.trim() && isLookingUpJob && (
              <p className="mt-2" role="status">Checking published Job ID…</p>
          )}
          {enteredJobId.trim() && !isLookingUpJob && !matchedJob && !jobLookupError && (
              <p className="mt-2 text-rose-700" role="status">This Job ID was not found or is no longer accepting applications.</p>
          )}
        </div>
      )}

      {/* Form Fields Grid */}
      <div className="grid gap-5 sm:grid-cols-2">
        {/* Job ID Field */}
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

        {/* Full Name */}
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

        {/* Email Address */}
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

        {/* Mobile Number */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
            Mobile Number <span className="text-rose-600">*</span>
          </label>
          <input
            {...register("mobileNumber")}
            aria-describedby={errors.mobileNumber ? "mobile-number-error" : undefined}
            aria-invalid={Boolean(errors.mobileNumber)}
            autoComplete="tel"
            className={inputClasses}
            placeholder="+91 98765 43210"
            type="tel"
          />
          <FieldError id="mobile-number-error" message={errors.mobileNumber?.message} />
        </div>

        {/* Current Location */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
            Current Location <span className="text-rose-600">*</span>
          </label>
          <input
            {...register("currentLocation")}
            aria-describedby={errors.currentLocation ? "location-error" : undefined}
            aria-invalid={Boolean(errors.currentLocation)}
            autoComplete="address-level2"
            className={inputClasses}
            placeholder="City, Country (e.g. Bengaluru, India)"
          />
          <FieldError id="location-error" message={errors.currentLocation?.message} />
        </div>

        {/* Notice Period */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
            Notice Period / Availability <span className="text-rose-600">*</span>
          </label>
          <select
            {...register("noticePeriod")}
            aria-describedby={errors.noticePeriod ? "notice-period-error" : undefined}
            aria-invalid={Boolean(errors.noticePeriod)}
            className={inputClasses}
          >
            <option value="">Select notice period</option>
            <option value="Immediate">Immediate</option>
            <option value="15 days">15 days</option>
            <option value="30 days">30 days</option>
            <option value="45 days">45 days</option>
            <option value="60 days">60 days</option>
            <option value="90 days">90 days</option>
          </select>
          <FieldError id="notice-period-error" message={errors.noticePeriod?.message} />
        </div>

        {/* Total Experience */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
            Total Experience (Years) <span className="text-rose-600">*</span>
          </label>
          <input
            {...register("totalExperience", { valueAsNumber: true })}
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

        {/* Relevant Experience */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
            Relevant Experience (Years)
          </label>
          <input
            {...register("relevantExperience", {
              setValueAs: (value) => (value === "" ? undefined : Number(value)),
            })}
            aria-describedby={errors.relevantExperience ? "relevant-experience-error" : undefined}
            aria-invalid={Boolean(errors.relevantExperience)}
            className={inputClasses}
            max={50}
            min={0}
            placeholder="e.g. 3.5"
            step="0.5"
            type="number"
          />
          <FieldError id="relevant-experience-error" message={errors.relevantExperience?.message} />
        </div>
      </div>

      {/* Primary Skills */}
      <div>
        <label className="block text-xs font-bold uppercase tracking-wider text-[#152B38]">
          Primary Skills &amp; Tech Stack <span className="text-rose-600">*</span>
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

      {/* Resume File Upload */}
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

      {/* Consent Checkbox per DOCX Section 6.2 */}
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

      {/* Submit Button */}
      <div className="pt-4 border-t border-[#DCE8ED]">
        <button
          className="inline-flex w-full items-center justify-center rounded-full bg-[oklch(39.8%_0.07_227.392)] px-8 py-3.5 text-sm font-semibold text-white shadow-md transition hover:bg-[#07394B] disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
          disabled={isSubmitting}
          type="submit"
        >
          {isSubmitting ? "Submitting Application..." : "Submit Application →"}
        </button>
      </div>
    </form>
    )}
    </>
  );
}
