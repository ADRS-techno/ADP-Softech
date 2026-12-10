
import mongoose from "mongoose";
import type { NextFunction, Response } from "express";
import type { AuthRequest } from "../middleware/auth.middleware";
import { logAuditEvent } from "../middleware/auditLog.middleware";
import {
  createJob,
  getAllJobs,
  getPublishedJobByJobId,
  getPublishedJobs,
  getJobById,
  updateJob,
  updateJobStatus,
  updateJobPublication,
  deleteJob,
  getJobVersionHistory,
  getOriginalJobDescriptionDownload,
  uploadOriginalJobDescription,
  type JobAccessContext,
} from "../services/job.service";
import type { Request, Response as ExpressResponse } from "express";
import type { PublishedJobsQuery } from "../validators/job.validator";
import { extractTextFromDocument } from "../utils/documentText";
import { parseJobDescription } from "../services/jdParsing.service";
import { parseJobDescriptionBodySchema } from "../validators/jobDescription.validator";

const notFoundMessages = new Set([
  "Job not found",
  "Client not found",
  "Recruiter not found",
  "Job version not found",
  "Original job description file not found",
]);
const invalidInputMessages = new Set([
  "Job title is required",
  "Location is required",
  "Minimum experience must be a non-negative number",
  "Maximum experience must be a non-negative number",
  "Positions must be a positive integer",
  "At least one mandatory skill is required",
  "Invalid work mode",
  "Invalid engagement type",
  "Invalid client ID",
  "Invalid job ID",
  "Invalid job description version",
  "Job description file is required",
]);

const forwardJobError = (next: NextFunction, error: unknown): void => {
  if (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error.name === "CastError" || error.name === "ValidationError")
  ) {
    next(error);
    return;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  ) {
    next(error);
    return;
  }

  const statusCode =
    error instanceof Error && notFoundMessages.has(error.message)
      ? 404
      : error instanceof Error && invalidInputMessages.has(error.message)
        ? 400
        : undefined;

  if (statusCode !== undefined && error instanceof Error) {
    next(Object.assign(new Error(error.message), { statusCode }));
    return;
  }

  next(error);
};

const validateJobId = (id: string, res: Response): boolean => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({
      success: false,
      message: "Invalid job ID",
    });
    return false;
  }

  return true;
};

export const getPublishedJobsController = async (
  req: Request,
  res: ExpressResponse,
  next: NextFunction
): Promise<void> => {
  try {
    const filters = res.locals.validatedRequest.query as PublishedJobsQuery;
    const result = await getPublishedJobs(filters);
    res.status(200).json({
      success: true,
      message: "Published jobs fetched successfully",
      ...result,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const getPublishedJobByJobIdController = async (
  req: Request<{ jobId: string }>,
  res: ExpressResponse,
  next: NextFunction
): Promise<void> => {
  try {
    const job = await getPublishedJobByJobId(req.params.jobId);
    if (!job) {
      next(Object.assign(new Error("Job not found"), { statusCode: 404 }));
      return;
    }

    res.status(200).json({
      success: true,
      message: "Published job fetched successfully",
      job,
    });
  } catch (error: unknown) {
    next(error);
  }
};

const getJobAccessContext = (
  req: AuthRequest,
  res: Response
): JobAccessContext | undefined => {
  const user = req.user;

  if (!user || typeof user.userId !== "string" || !user.userId.trim()) {
    res.status(401).json({
      success: false,
      message: "Unauthorized access",
    });
    return undefined;
  }

  return {
    userId: user.userId,
    role: user.role,
  };
};

const logJobAuditEvent = async (
  req: AuthRequest,
  options: Parameters<typeof logAuditEvent>[1]
): Promise<void> => {
  const authenticatedUser = req.user;
  if (!authenticatedUser) return;

  const auditRequest = Object.assign(req, {
    user: { _id: authenticatedUser.userId },
  });

  try {
    await logAuditEvent(auditRequest, options);
  } finally {
    req.user = authenticatedUser;
  }
};

// Create Job
export const createJobController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobAccessContext(req, res);
  if (!access) {
    return;
  }

  try {
    if (
      req.body.client !== undefined &&
      req.body.client !== null &&
      req.body.client !== "" &&
      !mongoose.Types.ObjectId.isValid(req.body.client)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid client ID",
      });
      return;
    }

    const job = await createJob(req.body, access);

    await logJobAuditEvent(req, {
      action: "CREATE",
      module: "JOB",
      description: "Job created successfully",
      entityId: job._id.toString(),
    });

    res.status(201).json({
      success: true,
      message: "Job created successfully",
      job,
    });
  } catch (error: unknown) {
    forwardJobError(next, error);
  }
};

// Get All Jobs
export const getAllJobsController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobAccessContext(req, res);
  if (!access) {
    return;
  }

  try {
    const jobs = await getAllJobs(access);

    res.status(200).json({
      success: true,
      message: "Jobs fetched successfully",
      total: jobs.length,
      jobs,
    });
  } catch (error: unknown) {
    forwardJobError(next, error);
  }
};

// Get Job By ID
export const getJobByIdController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobAccessContext(req, res);
  if (!access) {
    return;
  }

  try {
    const id = String(req.params.id);
    if (!validateJobId(id, res)) {
      return;
    }

    const job = await getJobById(id, access);

    res.status(200).json({
      success: true,
      message: "Job fetched successfully",
      job,
    });
  } catch (error: unknown) {
    forwardJobError(next, error);
  }
};

// Update Job
export const updateJobController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobAccessContext(req, res);
  if (!access) {
    return;
  }

  try {
    const id = String(req.params.id);
    if (!validateJobId(id, res)) {
      return;
    }

    if (
      req.body.client !== undefined &&
      !mongoose.Types.ObjectId.isValid(req.body.client)
    ) {
      res.status(400).json({
        success: false,
        message: "Invalid client ID",
      });
      return;
    }

    const job = await updateJob(id, req.body, access);

    await logJobAuditEvent(req, {
      action: "UPDATE",
      module: "JOB",
      description: "Job updated successfully",
      entityId: job._id.toString(),
    });

    res.status(200).json({
      success: true,
      message: "Job updated successfully",
      job,
    });
  } catch (error: unknown) {
    forwardJobError(next, error);
  }
};

// Update Job Status
export const updateJobStatusController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobAccessContext(req, res);
  if (!access) {
    return;
  }

  try {
    const id = String(req.params.id);
    if (!validateJobId(id, res)) {
      return;
    }

    const job = await updateJobStatus(id, req.body.status, access);

    await logJobAuditEvent(req, {
      action: "STATUS_CHANGE",
      module: "JOB",
      description: "Job status updated successfully",
      entityId: job._id.toString(),
    });

    res.status(200).json({
      success: true,
      message: "Job status updated successfully",
      job,
    });
  } catch (error: unknown) {
    forwardJobError(next, error);
  }
};

// Publish / Unpublish Job
export const updateJobPublicationController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobAccessContext(req, res);
  if (!access) {
    return;
  }

  try {
    const id = String(req.params.id);
    if (!validateJobId(id, res)) {
      return;
    }

    const job = await updateJobPublication(
      id,
      req.body.isPublished,
      access
    );

    await logJobAuditEvent(req, {
      action: "UPDATE",
      module: "JOB",
      description: `Job ${job.isPublished ? "published" : "unpublished"} successfully`,
      entityId: job._id.toString(),
    });

    res.status(200).json({
      success: true,
      message: `Job ${
        req.body.isPublished ? "published" : "unpublished"
      } successfully`,
      job,
    });
  } catch (error: unknown) {
    forwardJobError(next, error);
  }
};

// Delete Job
export const deleteJobController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobAccessContext(req, res);
  if (!access) {
    return;
  }

  try {
    const id = String(req.params.id);
    if (!validateJobId(id, res)) {
      return;
    }

    const job = await deleteJob(id, access);

    await logJobAuditEvent(req, {
      action: "DELETE",
      module: "JOB",
      description: "Job deleted successfully",
      entityId: job._id.toString(),
    });

    res.status(200).json({
      success: true,
      message: "Job deleted successfully",
      job,
    });
  } catch (error: unknown) {
    forwardJobError(next, error);
  }
};

export const getJobVersionHistoryController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobAccessContext(req, res);
  if (!access) return;

  try {
    const id = String(req.params.id);
    if (!validateJobId(id, res)) return;

    const versions = await getJobVersionHistory(id, access);
    res.status(200).json({
      success: true,
      message: "Job description versions fetched successfully",
      total: versions.length,
      versions,
    });
  } catch (error: unknown) {
    forwardJobError(next, error);
  }
};

export const uploadOriginalJobDescriptionController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobAccessContext(req, res);
  if (!access) return;

  try {
    const id = String(req.params.id);
    if (!validateJobId(id, res)) return;
    if (!req.file) {
      forwardJobError(next, new Error("Job description file is required"));
      return;
    }

    const extension = req.file.originalname
      .split(/[\\/]/)
      .pop()
      ?.split(".")
      .pop()
      ?.toLowerCase();
    const format =
      extension === "pdf" || extension === "doc" || extension === "docx"
        ? extension
        : undefined;
    if (!format) {
      forwardJobError(next, new Error("Only PDF, DOC and DOCX files are allowed"));
      return;
    }

    const version = await uploadOriginalJobDescription(
      id,
      req.file,
      format,
      access
    );
    await logJobAuditEvent(req, {
      action: "UPLOAD",
      module: "JOB",
      description: "Original job description uploaded",
      entityId: id,
      metadata: { version: version.version },
    });

    res.status(201).json({
      success: true,
      message: "Original job description uploaded successfully",
      version: {
        version: version.version,
        snapshot: version.snapshot,
        originalJDFileName: version.originalJDFileName,
        originalJDMimeType: version.originalJDMimeType,
        originalJDFileSize: version.originalJDFileSize,
        createdAt: version.createdAt,
      },
    });
  } catch (error: unknown) {
    forwardJobError(next, error);
  }
};

export const downloadOriginalJobDescriptionController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobAccessContext(req, res);
  if (!access) return;

  try {
    const id = String(req.params.id);
    if (!validateJobId(id, res)) return;
    const version = Number(req.params.version);
    if (!Number.isInteger(version) || version < 1) {
      forwardJobError(next, new Error("Invalid job description version"));
      return;
    }

    const download = await getOriginalJobDescriptionDownload(
      id,
      version,
      access
    );
    await logJobAuditEvent(req, {
      action: "DOWNLOAD",
      module: "JOB",
      description: "Authorized original job description download link issued",
      entityId: id,
      metadata: { version: download.version },
    });

    res.status(200).json({
      success: true,
      message: "Original job description download link generated",
      ...download,
    });
  } catch (error: unknown) {
    forwardJobError(next, error);
  }
};

export const extractJobDescriptionTextController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (!req.file) {
      forwardJobError(next, new Error("Job description file is required"));
      return;
    }

    const text = await extractTextFromDocument(
      req.file.buffer,
      req.file.mimetype
    );

    res.status(200).json({
      success: true,
      message: "Job description text extracted successfully",
      fileName: req.file.originalname,
      text,
    });
  } catch (error: unknown) {
    forwardJobError(next, error);
  }
};

export const parseJobDescriptionController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (req.file) {
      const result = await parseJobDescription({ file: req.file });

      res.status(200).json({
        success: true,
        message: "Job description parsed successfully",
        jobDescription: {
          ...result.fields,
          rawJdText: result.rawJdText,
          source: result.source,
          parsingStatus: result.parsingStatus,
          fileName: result.fileName,
          mimeType: result.mimeType,
          fileSize: result.fileSize,
        },
        aiUsed: result.aiUsed,
        warnings: result.warnings,
        missingFields: result.missingFields,
      });
      return;
    }

    const validation = parseJobDescriptionBodySchema.safeParse(req.body ?? {});
    if (!validation.success) {
      res.status(400).json({
        success: false,
        message: "Validation failed",
        errors: validation.error.issues.map((issue) => {
          const path = issue.path.join(".");
          return `body${path ? `.${path}` : ""}: ${issue.message}`;
        }),
      });
      return;
    }

    const result = await parseJobDescription({ text: validation.data.text });

    res.status(200).json({
      success: true,
      message: "Job description parsed successfully",
      jobDescription: {
        ...result.fields,
        rawJdText: result.rawJdText,
        source: result.source,
        parsingStatus: result.parsingStatus,
        fileName: result.fileName,
        mimeType: result.mimeType,
        fileSize: result.fileSize,
      },
      aiUsed: result.aiUsed,
      warnings: result.warnings,
      missingFields: result.missingFields,
    });
  } catch (error: unknown) {
    next(error);
  }
};
