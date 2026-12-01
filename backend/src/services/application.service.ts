
import mongoose, { type FilterQuery } from "mongoose";
import Application, {
  type IApplication,
} from "../models/Application";
import {
  APPLICATION_STATUSES,
  type ApplicationStatus,
} from "../constants/applicationStatus";
import Candidate from "../models/Candidate";
import PendingCandidate from "../models/PendingCandidate";
import Job from "../models/Job";
import { ensureCurrentJobVersion } from "./jobVersion.service";
import { generateApplicationId } from "../utils/applicationId";
import { finalizeCandidateIntake } from "./candidate.service";
import Resume from "../models/Resume";
import { createResumeVersion } from "./resumeUpload.service";
import { createStatusHistory } from "./applicationStatusHistory.service";
import { consumeApplicationVerification } from "./applicationVerification.service";
import {
  getApplicationAccessFilter,
  type ApplicationAccessContext,
} from "./applicationAccess.service";
import {
  findJobByIdentifier,
  isValidJobIdentifier,
} from "../utils/jobIdentifier";
export interface CreateApplicationInput {
  candidateId: string;
  jobId: string;
  verificationCode: string;
  resumeFile?: Express.Multer.File;
  resumeMimeType?: string;
}

export interface CreatedApplicationResult {
  application: IApplication;
  jobId: string;
  jobTitle: string;
  resubmitted: boolean;
}

export const createApplication = async (
  applicationData: CreateApplicationInput
): Promise<CreatedApplicationResult> => {
  if (
    !applicationData ||
    typeof applicationData.candidateId !== "string" ||
    typeof applicationData.jobId !== "string" ||
    typeof applicationData.verificationCode !== "string"
  ) {
    throw new Error("Invalid application submission");
  }

  if (!mongoose.Types.ObjectId.isValid(applicationData.candidateId)) {
    throw new Error("Invalid candidate ID");
  }

  if (!isValidJobIdentifier(applicationData.jobId)) {
    throw new Error("Invalid job ID");
  }

  // Check job
  const job = await findJobByIdentifier(applicationData.jobId);

  if (!job) {
    throw new Error("Job not found");
  }

  // Check whether job is active and public
  if (
    job.status !== "active" ||
    !job.isPublished ||
    (job.deadline != null && job.deadline <= new Date())
  ) {
    throw new Error("This job is not accepting applications");
  }

  // Check candidate only after job validation to avoid exposing candidate existence.
  const existingCandidate = await Candidate.findById(applicationData.candidateId);
  const pendingCandidate = existingCandidate
    ? null
    : await PendingCandidate.findById(applicationData.candidateId);
  const applicant = pendingCandidate ?? existingCandidate;

  if (!applicant) {
    throw Object.assign(new Error("Unable to verify applicant email"), {
      statusCode: 401,
    });
  }

  if (
    pendingCandidate &&
    pendingCandidate.expiresAt.getTime() <= Date.now()
  ) {
    throw Object.assign(new Error("Unable to verify applicant email"), {
      statusCode: 401,
    });
  }

  if (
    applicant.consent !== true ||
    !applicant.consentAt ||
    applicant.clientSharingConsent !== true
  ) {
    throw new Error("Consent is required");
  }
  if (applicationData.resumeFile && !applicationData.resumeMimeType) {
    throw new Error("Invalid application submission");
  }

  const existingCandidateForSubmission =
    existingCandidate ??
    (await Candidate.findOne({
      email: applicant.email.trim().toLowerCase(),
      mobileNumber: applicant.mobileNumber.trim(),
    }));
  const priorApplication = existingCandidateForSubmission
    ? await Application.findOne({
        candidate: existingCandidateForSubmission._id,
        job: job._id,
      })
    : null;
  if (priorApplication && !applicationData.resumeFile) {
    throw new Error("Candidate has already applied for this job");
  }

  if (!/^\d{6}$/.test(applicationData.verificationCode)) {
    throw Object.assign(new Error("Unable to verify applicant email"), {
      statusCode: 401,
    });
  }

  await consumeApplicationVerification(
    applicant._id.toString(),
    job._id.toString(),
    applicationData.verificationCode
  );

  const candidate = pendingCandidate
    ? await finalizeCandidateIntake(pendingCandidate)
    : existingCandidate;

  if (!candidate) {
    throw Object.assign(new Error("Unable to verify applicant email"), {
      statusCode: 401,
    });
  }

  const jdVersion = await ensureCurrentJobVersion(job);

  // An updated submission is accepted only with a new resume and recorded
  // against the existing application instead of silently discarded.
  const existingApplication = await Application.findOne({
    candidate: candidate._id,
    job: job._id,
  });

  if (existingApplication) {
    if (!applicationData.resumeFile || !applicationData.resumeMimeType) {
      throw new Error("Candidate has already applied for this job");
    }

    const resume = await createResumeVersion(
      candidate._id.toString(),
      applicationData.resumeFile,
      applicationData.resumeMimeType
    );
    existingApplication.resume = resume._id;
    existingApplication.resumeVersion = resume.version;
    existingApplication.submissionHistory.push({
      resume: resume._id,
      resumeVersion: resume.version,
      submittedAt: new Date(),
    });
    await existingApplication.save();
    return {
      application: existingApplication,
      jobId: job.jobId,
      jobTitle: job.jobTitle,
      resubmitted: true,
    };
  }

  const applicationId = await generateApplicationId();
  const resume = applicationData.resumeFile
    ? await createResumeVersion(
        candidate._id.toString(),
        applicationData.resumeFile,
        applicationData.resumeMimeType ?? ""
      )
    : await Resume.findOne({ candidate: candidate._id }).sort({ version: -1 });

  // Create application
  let application: IApplication;
  try {
    application = await Application.create({
      applicationId,
      candidate: candidate._id,
      job: job._id,
      jdVersion: jdVersion._id,
      jdVersionNumber: jdVersion.version,
      resume: resume?._id,
      resumeVersion: resume?.version,
      submissionHistory: resume
        ? [
            {
              resume: resume._id,
              resumeVersion: resume.version,
              submittedAt: new Date(),
            },
          ]
        : [],
    });
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000
    ) {
      throw new Error("Candidate has already applied for this job");
    }

    throw error;
  }

  return {
    application,
    jobId: job.jobId,
    jobTitle: job.jobTitle,
    resubmitted: false,
  };
};

export const getAllApplications = async (
  filters: {
    status?: string;
    jobId?: string;
    search?: string;
    location?: string;
    minExperience?: number;
    maxExperience?: number;
    startDate?: string;
    endDate?: string;
    page?: number;
    limit?: number;
    sortBy?: "createdAt" | "updatedAt" | "applicationId" | "status";
    sortOrder?: "asc" | "desc";
  },
  access: ApplicationAccessContext
) => {
  const conditions: FilterQuery<IApplication>[] = [];

  // Filter by application status
  if (filters?.status !== undefined) {
    if (!APPLICATION_STATUSES.some((status) => status === filters.status)) {
      throw new Error("Invalid application status");
    }

    conditions.push({ status: filters.status });
  }

  // Filter by job ID
  if (filters?.jobId !== undefined) {
    if (!mongoose.Types.ObjectId.isValid(filters.jobId)) {
      throw new Error("Invalid job ID");
    }

    conditions.push({ job: filters.jobId });
  }

  // Search application ID, candidate name/email, and job ID/title.
  if (filters?.search) {
    const search = filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const [candidates, jobs] = await Promise.all([
      Candidate.find({
        $or: [
          { fullName: { $regex: search, $options: "i" } },
          { email: { $regex: search, $options: "i" } },
          { mobileNumber: { $regex: search, $options: "i" } },
          { currentLocation: { $regex: search, $options: "i" } },
          { primarySkills: { $regex: search, $options: "i" } },
        ],
      }).select("_id"),
      Job.find({
        $or: [
          { jobId: { $regex: search, $options: "i" } },
          { jobTitle: { $regex: search, $options: "i" } },
        ],
      }).select("_id"),
    ]);

    conditions.push({
      $or: [
        { applicationId: { $regex: search, $options: "i" } },
        { candidate: { $in: candidates.map((candidate) => candidate._id) } },
        { job: { $in: jobs.map((job) => job._id) } },
      ],
    });
  }

  if (filters.location) {
    const location = filters.location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    const candidates = await Candidate.find({
      currentLocation: { $regex: location, $options: "i" },
    }).select("_id");
    conditions.push({
      candidate: { $in: candidates.map((candidate) => candidate._id) },
    });
  }

  if (
    filters.minExperience !== undefined ||
    filters.maxExperience !== undefined
  ) {
    const experience: { $gte?: number; $lte?: number } = {};
    if (filters.minExperience !== undefined) {
      experience.$gte = filters.minExperience;
    }
    if (filters.maxExperience !== undefined) {
      experience.$lte = filters.maxExperience;
    }
    const candidates = await Candidate.find({
      totalExperience: experience,
    }).select("_id");
    conditions.push({
      candidate: { $in: candidates.map((candidate) => candidate._id) },
    });
  }

  const appliedAt: { $gte?: Date; $lt?: Date } = {};
  if (filters.startDate) {
    appliedAt.$gte = new Date(`${filters.startDate}T00:00:00.000Z`);
  }
  if (filters.endDate) {
    appliedAt.$lt = new Date(
      new Date(`${filters.endDate}T00:00:00.000Z`).getTime() +
        24 * 60 * 60 * 1000
    );
  }
  if (Object.keys(appliedAt).length > 0) {
    conditions.push({ appliedAt });
  }

  const accessFilter = await getApplicationAccessFilter(access);
  if (Object.keys(accessFilter).length > 0) {
    conditions.push(accessFilter);
  }

  const query: FilterQuery<IApplication> =
    conditions.length === 0
      ? {}
      : conditions.length === 1
        ? conditions[0]
        : { $and: conditions };

  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  const skip = (page - 1) * limit;
  const sortBy = filters.sortBy ?? "createdAt";
  const sortOrder = filters.sortOrder === "asc" ? 1 : -1;
  const [applications, total] = await Promise.all([
    Application.find(query)
      .populate("candidate")
      .populate("job")
      .populate("resume", "originalFileName mimeType fileSize version uploadedAt")
      .populate(
        "submissionHistory.resume",
        "originalFileName mimeType fileSize version uploadedAt"
      )
      .sort({ [sortBy]: sortOrder, _id: sortOrder })
      .skip(skip)
      .limit(limit),
    Application.countDocuments(query),
  ]);

  return {
    applications,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export const getApplicationById = async (
  applicationId: string,
  access: ApplicationAccessContext
) => {
  if (!mongoose.Types.ObjectId.isValid(applicationId)) {
    throw new Error("Invalid application ID");
  }

  const accessFilter = await getApplicationAccessFilter(access);
  const application = await Application.findOne({
    _id: applicationId,
    ...accessFilter,
  })
    .populate("candidate")
    .populate("job")
    .populate("resume", "originalFileName mimeType fileSize version uploadedAt")
    .populate(
      "submissionHistory.resume",
      "originalFileName mimeType fileSize version uploadedAt"
    );

  if (!application) {
    throw new Error("Application not found");
  }

  return application;
};

export const updateApplicationTags = async (
  applicationId: string,
  tags: string[],
  access: ApplicationAccessContext
): Promise<IApplication> => {
  if (!mongoose.Types.ObjectId.isValid(applicationId)) {
    throw new Error("Invalid application ID");
  }
  const accessFilter = await getApplicationAccessFilter(access);
  const normalizedTags = tags.map((tag) => tag.trim());
  if (
    normalizedTags.length > 20 ||
    normalizedTags.some((tag) => !tag || tag.length > 50) ||
    new Set(normalizedTags.map((tag) => tag.toLowerCase())).size !==
      normalizedTags.length
  ) {
    throw new Error("Invalid application tags");
  }

  const application = await Application.findOneAndUpdate(
    { _id: applicationId, ...accessFilter },
    { $set: { tags: normalizedTags } },
    { new: true, runValidators: true }
  )
    .populate("candidate")
    .populate("job")
    .populate("resume", "originalFileName mimeType fileSize version uploadedAt")
    .populate(
      "submissionHistory.resume",
      "originalFileName mimeType fileSize version uploadedAt"
    );
  if (!application) throw new Error("Application not found");
  return application;
};

export const updateApplicationStatus = async (
  applicationId: string,
  status: ApplicationStatus,
  changedBy: string,
  access: ApplicationAccessContext,
  remarks?: string
) => {
  if (
    !APPLICATION_STATUSES.some(
      (applicationStatus) => applicationStatus === status
    )
  ) {
    throw new Error("Invalid application status");
  }

  if (!mongoose.Types.ObjectId.isValid(applicationId)) {
    throw new Error("Invalid application ID");
  }

  const session = await mongoose.startSession();

  try {
    let updatedApplication: IApplication | null = null;

    await session.withTransaction(async () => {
      const accessFilter = await getApplicationAccessFilter(access, session);
      const scopedFilter = { _id: applicationId, ...accessFilter };
      const existingApplication = await Application.findOne(scopedFilter)
        .session(session);

      if (!existingApplication) {
        throw new Error("Application not found");
      }

      const previousStatus = existingApplication.status;

      if (previousStatus === status) {
        throw new Error("Application is already in this status");
      }

      updatedApplication = await Application.findOneAndUpdate(
        scopedFilter,
        { status },
        { new: true, runValidators: true, session }
      )
        .populate("candidate")
        .populate("job")
        .session(session);

      if (!updatedApplication) {
        throw new Error("Application not found");
      }

      await createStatusHistory(
        applicationId,
        previousStatus,
        status,
        changedBy,
        remarks,
        session
      );
    });

    if (!updatedApplication) {
      throw new Error("Application not found");
    }

    return updatedApplication;
  } finally {
    await session.endSession();
  }
};
