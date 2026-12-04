
import mongoose from "mongoose";
import type { NextFunction, Request, Response } from "express";
import type { ApplicationStatus } from "../constants/applicationStatus";
import type { AuthRequest } from "../middleware/auth.middleware";
import { logAuditEvent } from "../middleware/auditLog.middleware";
import {
  createApplication,
  getAllApplications,
  getApplicationById,
  updateApplicationStatus,
  updateApplicationTags,
} from "../services/application.service";
import type { ApplicationAccessContext } from "../services/applicationAccess.service";
import { requestApplicationVerification } from "../services/applicationVerification.service";
import { validateResumeFileContent } from "../middleware/resumeUpload.middleware";
import { isValidJobIdentifier } from "../utils/jobIdentifier";
import Candidate from "../models/Candidate";
import { notifyApplicationSubmission } from "../services/notification.service";

const forwardApplicationError = (
  error: unknown,
  next: NextFunction,
  statusCode: number,
  knownMessages: Set<string>,
  statusOverrides?: ReadonlyMap<string, number>
): void => {
  if (error instanceof Error && knownMessages.has(error.message)) {
    next(
      Object.assign(new Error(error.message), {
        statusCode: statusOverrides?.get(error.message) ?? statusCode,
      })
    );
    return;
  }

  next(error);
};

type PublicApplicationBody = {
  candidateId?: unknown;
  jobId?: unknown;
  verificationCode?: unknown;
};

const logApplicationAuditEvent = async (
  req: AuthRequest,
  options: Parameters<typeof logAuditEvent>[1]
): Promise<void> => {
  const authenticatedUser = req.user;

  if (!authenticatedUser) {
    try {
      await logAuditEvent(req, options);
    } catch (error: unknown) {
      console.error("Application audit logging failed:", error);
    }
    return;
  }

  const auditRequest = Object.assign(req, {
    user: { _id: authenticatedUser.userId },
  });

  try {
    await logAuditEvent(auditRequest, options);
  } catch (error: unknown) {
    console.error("Application audit logging failed:", error);
  } finally {
    req.user = authenticatedUser;
  }
};

const createApplicationErrors = new Set([
  "Invalid application submission",
  "Invalid candidate ID",
  "Invalid job ID",
  "Job not found",
  "This job is not accepting applications",
  "Consent is required",
  "Candidate already exists with this email or mobile number",
  "Candidate has already applied for this job",
  "Unable to verify applicant email",
]);
const applicationQueryErrors = new Set([
  "Invalid application status",
  "Invalid job ID",
]);
const applicationLookupErrors = new Set([
  "Invalid application ID",
  "Application not found",
]);
const applicationStatusErrors = new Set([
  "Invalid application status",
  "Invalid application ID",
  "Application not found",
  "Application is already in this status",
]);

export const createApplicationController = async (
  req: AuthRequest & Request<unknown, unknown, PublicApplicationBody>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const body = req.body ?? {};
    const { candidateId, jobId, verificationCode } = body;

    if (
      typeof candidateId !== "string" ||
      typeof jobId !== "string" ||
      typeof verificationCode !== "string"
    ) {
      res.status(400).json({
        success: false,
        message: "Candidate ID, job ID, and verification code are required",
      });
      return;
    }

    if (
      !mongoose.Types.ObjectId.isValid(candidateId) ||
      !isValidJobIdentifier(jobId)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid candidate or job ID",
      });
      return;
    }
    if (!req.file) {
      res.status(400).json({
        success: false,
        message: "Resume file is required",
      });
      return;
    }

    const application = await createApplication({
      candidateId,
      jobId,
      verificationCode,
      resumeFile: req.file,
      resumeMimeType: req.file
        ? (
            await validateResumeFileContent(
              req.file.buffer,
              req.file.originalname,
              req.file.mimetype
            )
          ).mime
        : undefined,
    });

    await logApplicationAuditEvent(req, {
      action: application.resubmitted ? "UPDATE" : "CREATE",
      module: "APPLICATION",
      description: application.resubmitted
        ? "Application submission updated with a new resume"
        : "Application submitted successfully",
      entityId: application.application._id.toString(),
    });

    let notificationStatus: Awaited<ReturnType<typeof notifyApplicationSubmission>> = {
      candidateAcknowledgement: "failed",
      internalNotification: "failed",
    };
    try {
      const candidate = await Candidate.findById(application.application.candidate)
        .select("fullName email")
        .lean();
      if (!candidate) {
        throw new Error("Candidate record not found for notification");
      }
      notificationStatus = await notifyApplicationSubmission({
        candidateName: candidate.fullName,
        candidateEmail: candidate.email,
        applicationId: application.application.applicationId,
        jobId: application.jobId,
        jobTitle: application.jobTitle,
      });
    } catch (error: unknown) {
      console.error("Application notification processing failed", {
        errorName: error instanceof Error ? error.name : "UnknownError",
      });
    }

    res.status(application.resubmitted ? 200 : 201).json({
      success: true,
      message: application.resubmitted
        ? "Application submission updated successfully"
        : "Application submitted successfully",
      application: {
        applicationId: application.application.applicationId,
        jobId: application.jobId,
        jobTitle: application.jobTitle,
        status: application.application.status,
        appliedAt: application.application.appliedAt,
        resumeVersion: application.application.resumeVersion,
      },
      resubmitted: application.resubmitted,
      notificationStatus,
    });
  } catch (error: unknown) {
    forwardApplicationError(
      error,
      next,
      400,
      createApplicationErrors,
      new Map([
        ["Unable to verify applicant email", 401],
        ["Candidate already exists with this email or mobile number", 409],
      ])
    );
  }
};

export const requestApplicationVerificationController = async (
  req: Request<unknown, unknown, PublicApplicationBody>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const genericResponse = () => {
    res.status(202).json({
      success: true,
      message:
        "Request received. If eligible, a verification code may be sent to the candidate's email. This response does not confirm eligibility.",
    });
  };
  const body = req.body ?? {};
  const { candidateId, jobId } = body;

  if (typeof candidateId !== "string" || typeof jobId !== "string") {
    res.status(400).json({
      success: false,
      message: "Candidate ID and job ID are required",
    });
    return;
  }

  if (
    !mongoose.Types.ObjectId.isValid(candidateId) ||
    !isValidJobIdentifier(jobId)
  ) {
    res.status(400).json({
      success: false,
      message: "Invalid candidate or job ID",
    });
    return;
  }

  try {
    await requestApplicationVerification(candidateId, jobId);
  } catch (error: unknown) {
    if (
      typeof error === "object" &&
      error !== null &&
      "statusCode" in error &&
      error.statusCode === 503
    ) {
      genericResponse();
      return;
    }

    next(error);
    return;
  }

  genericResponse();
};

export const getAllApplicationsController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const access = req.user;
  if (!access) {
    res.status(401).json({
      success: false,
      message: "Unauthorized access",
    });
    return;
  }

  try {
    const {
      status,
      jobId,
      search,
      location,
      minExperience,
      maxExperience,
      startDate,
      endDate,
      page,
      limit,
      sortBy,
      sortOrder,
    } = req.query;

    const result = await getAllApplications(
      {
        status: status as string,
        jobId: jobId as string,
        search: search as string,
        location: location as string,
        minExperience:
          minExperience === undefined ? undefined : Number(minExperience),
        maxExperience:
          maxExperience === undefined ? undefined : Number(maxExperience),
        startDate: startDate as string,
        endDate: endDate as string,
        page: page === undefined ? undefined : Number(page),
        limit: limit === undefined ? undefined : Number(limit),
        sortBy: sortBy as
          | "createdAt"
          | "updatedAt"
          | "applicationId"
          | "status",
        sortOrder: sortOrder as "asc" | "desc",
      },
      access
    );

    res.status(200).json({
      success: true,
      message: "Applications fetched successfully",
      total: result.pagination.total,
      pagination: result.pagination,
      applications: result.applications,
    });
  } catch (error: unknown) {
    forwardApplicationError(error, next, 400, applicationQueryErrors);
  }
};

export const getApplicationByIdController = async (
  req: AuthRequest & Request<{ id: string }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const access: ApplicationAccessContext | undefined = req.user;
  if (!access) {
    res.status(401).json({
      success: false,
      message: "Unauthorized access",
    });
    return;
  }

  try {
    const { id } = req.params;

    if (!id) {
      res.status(400).json({
        success: false,
        message: "Application ID is required",
      });
      return;
    }

    const application = await getApplicationById(id, access);

    res.status(200).json({
      success: true,
      message: "Application fetched successfully",
      application,
    });
  } catch (error: unknown) {
    forwardApplicationError(error, next, 404, applicationLookupErrors);
  }
};

export const updateApplicationStatusController = async (
  req: AuthRequest &
    Request<
      { id: string },
      unknown,
      { status?: ApplicationStatus; remarks?: string }
    >,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const access: ApplicationAccessContext | undefined = req.user;
  if (!access) {
    res.status(401).json({
      success: false,
      message: "Unauthorized access",
    });
    return;
  }

  try {
    const { id } = req.params;
    const { status, remarks } = req.body;
    const changedBy = req.user?.userId;

    if (!id) {
      res.status(400).json({
        success: false,
        message: "Application ID is required",
      });
      return;
    }

    if (!status) {
      res.status(400).json({
        success: false,
        message: "Application status is required",
      });
      return;
    }

    if (!changedBy) {
      res.status(401).json({
        success: false,
        message: "Authenticated user not found",
      });
      return;
    }

    const application = await updateApplicationStatus(
      id,
      status,
      changedBy,
      access,
      remarks
    );

    await logApplicationAuditEvent(req, {
      action: "STATUS_CHANGE",
      module: "APPLICATION",
      description: "Application status updated successfully",
      entityId: id,
    });

    res.status(200).json({
      success: true,
      message: "Application status updated successfully",
      application,
    });
  } catch (error: unknown) {
    forwardApplicationError(error, next, 400, applicationStatusErrors);
  }
};

export const updateApplicationTagsController = async (
  req: AuthRequest & Request<{ id: string }, unknown, { tags: string[] }>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  const access = req.user;
  if (!access) {
    res.status(401).json({
      success: false,
      message: "Unauthorized access",
    });
    return;
  }

  try {
    const application = await updateApplicationTags(
      req.params.id,
      req.body.tags,
      access
    );
    await logApplicationAuditEvent(req, {
      action: "UPDATE",
      module: "APPLICATION",
      description: "Application tags updated",
      entityId: req.params.id,
      metadata: { tags: application.tags },
    });
    res.status(200).json({
      success: true,
      message: "Application tags updated successfully",
      application,
    });
  } catch (error: unknown) {
    forwardApplicationError(
      error,
      next,
      400,
      new Set(["Invalid application ID", "Invalid application tags", "Application not found"]),
      new Map([["Application not found", 404]])
    );
  }
};
