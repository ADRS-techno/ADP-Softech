import type { NextFunction, Response } from "express";
import type { AuthRequest } from "../middleware/auth.middleware";
import { logAuditEvent } from "../middleware/auditLog.middleware";
import {
  createJobDescription,
  getJobDescriptionById,
  getJobDescriptions,
  updateJobDescription,
  deleteJobDescription,
  uploadJobDescriptionFile,
  downloadJobDescriptionFile,
  convertJobDescriptionToJob,
  bulkParseJobDescriptions,
} from "../services/jobDescription.service";
import { GoogleSheetsService } from "../integrations/ai.provider";
import type { Request, Response as ExpressResponse } from "express";
import {
  jobDescriptionIdParamsSchema,
  createJobDescriptionSchema,
  updateJobDescriptionSchema,
} from "../validators/jobDescription.validator";
import { validateRequest } from "../middleware/validate.middleware";
import { jobDescriptionUpload, validateJobDescriptionFileContent } from "../middleware/jobDescriptionUpload.middleware";
import { parseJobDescription } from "../services/jdParsing.service";
import { parseJobDescriptionBodySchema } from "../validators/jobDescription.validator";
import { extractTextFromDocument } from "../utils/documentText";
import JobDescription from "../models/JobDescription";

const notFoundMessages = new Set(["Job description not found", "No file attached to this job description"]);

const forwardError = (next: NextFunction, error: unknown): void => {
  const statusCode =
    error instanceof Error && notFoundMessages.has(error.message)
      ? 404
      : error instanceof Error && error.message.includes("Invalid")
        ? 400
        : undefined;

  if (statusCode !== undefined && error instanceof Error) {
    next(Object.assign(new Error(error.message), { statusCode }));
    return;
  }

  next(error);
};

const getJobDescriptionAccessContext = (
  req: AuthRequest,
  res: Response
): { userId: string; role: string } | undefined => {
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

const logJobDescriptionAuditEvent = async (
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

export const createJobDescriptionController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobDescriptionAccessContext(req, res);
  if (!access) return;

  try {
    const jd = await createJobDescription(req.body, access);

    await logJobDescriptionAuditEvent(req, {
      action: "CREATE",
      module: "JOB_DESCRIPTION",
      description: "Job description created successfully",
      entityId: jd._id.toString(),
    });

    res.status(201).json({
      success: true,
      message: "Job description created successfully",
      jobDescription: jd,
    });
  } catch (error: unknown) {
    forwardError(next, error);
  }
};

export const getJobDescriptionsController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobDescriptionAccessContext(req, res);
  if (!access) return;

  try {
    const page = Number(req.query.page) || 1;
    const limit = Math.min(Number(req.query.limit) || 20, 100);
    const source = req.query.source as string | undefined;
    const parsingStatus = req.query.parsingStatus as string | undefined;
    const sortBy = (req.query.sortBy as string) || "createdAt";
    const sortOrder = (req.query.sortOrder as "asc" | "desc") || "desc";

    const result = await getJobDescriptions(access, {
      source,
      parsingStatus,
      page,
      limit,
      sortBy,
      sortOrder,
    });

    res.status(200).json({
      success: true,
      message: "Job descriptions fetched successfully",
      ...result,
    });
  } catch (error: unknown) {
    forwardError(next, error);
  }
};

export const getJobDescriptionByIdController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobDescriptionAccessContext(req, res);
  if (!access) return;

  try {
    const id = req.params.id;
    const jd = await getJobDescriptionById(id, access);

    res.status(200).json({
      success: true,
      message: "Job description fetched successfully",
      jobDescription: jd,
    });
  } catch (error: unknown) {
    forwardError(next, error);
  }
};

export const updateJobDescriptionController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobDescriptionAccessContext(req, res);
  if (!access) return;

  try {
    const id = req.params.id;
    const jd = await updateJobDescription(id, req.body, access);

    await logJobDescriptionAuditEvent(req, {
      action: "UPDATE",
      module: "JOB_DESCRIPTION",
      description: "Job description updated successfully",
      entityId: jd._id.toString(),
    });

    res.status(200).json({
      success: true,
      message: "Job description updated successfully",
      jobDescription: jd,
    });
  } catch (error: unknown) {
    forwardError(next, error);
  }
};

export const deleteJobDescriptionController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobDescriptionAccessContext(req, res);
  if (!access) return;

  try {
    const id = req.params.id;
    const jd = await deleteJobDescription(id, access);

    await logJobDescriptionAuditEvent(req, {
      action: "DELETE",
      module: "JOB_DESCRIPTION",
      description: "Job description deleted successfully",
      entityId: jd._id.toString(),
    });

    res.status(200).json({
      success: true,
      message: "Job description deleted successfully",
      jobDescription: jd,
    });
  } catch (error: unknown) {
    forwardError(next, error);
  }
};

export const uploadJobDescriptionFileController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobDescriptionAccessContext(req, res);
  if (!access) return;

  try {
    const id = req.params.id;
    if (!req.file) {
      forwardError(next, new Error("Job description file is required"));
      return;
    }

    const result = await uploadJobDescriptionFile(id, req.file, access);

    await logJobDescriptionAuditEvent(req, {
      action: "UPLOAD",
      module: "JOB_DESCRIPTION",
      description: "Job description file uploaded",
      entityId: id,
      metadata: { fileName: req.file.originalname },
    });

    res.status(201).json({
      success: true,
      message: "Job description file uploaded successfully",
      file: result,
    });
  } catch (error: unknown) {
    forwardError(next, error);
  }
};

export const downloadJobDescriptionFileController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobDescriptionAccessContext(req, res);
  if (!access) return;

  try {
    const id = req.params.id;
    const download = await downloadJobDescriptionFile(id, access);

    await logJobDescriptionAuditEvent(req, {
      action: "DOWNLOAD",
      module: "JOB_DESCRIPTION",
      description: "Job description file download link generated",
      entityId: id,
    });

    res.status(200).json({
      success: true,
      message: "Job description file download link generated",
      ...download,
    });
  } catch (error: unknown) {
    forwardError(next, error);
  }
};

export const parseJobDescriptionController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    if (req.file) {
      const text = await extractTextFromDocument(req.file.buffer, req.file.mimetype);
      const result = await parseJobDescription({ text });

      res.status(200).json({
        success: true,
        message: "Job description parsed successfully",
        jobDescription: {
          ...result.fields,
          rawJdText: result.rawJdText,
          source: "upload",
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
        source: "paste",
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

export const convertJobDescriptionToJobController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobDescriptionAccessContext(req, res);
  if (!access) return;

  try {
    const { jobDescriptionId, jobId, overrides = {} } = req.body;

    if (!jobDescriptionId) {
      res.status(400).json({
        success: false,
        message: "Job description ID is required",
      });
      return;
    }

    const result = await convertJobDescriptionToJob({ jobDescriptionId, jobId, overrides }, access);

    await logJobDescriptionAuditEvent(req, {
      action: "CONVERT",
      module: "JOB_DESCRIPTION",
      description: "Job description converted to job",
      entityId: jobDescriptionId,
      metadata: { jobId: result.jobId },
    });

    res.status(201).json({
      success: true,
      message: "Job created from job description successfully",
      ...result,
    });
  } catch (error: unknown) {
    forwardError(next, error);
  }
};

export const bulkParseJobDescriptionsController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobDescriptionAccessContext(req, res);
  if (!access) return;

  try {
    if (!req.files || !Array.isArray(req.files) || req.files.length === 0) {
      res.status(400).json({
        success: false,
        message: "At least one file is required",
      });
      return;
    }

    const source = (req.query.source as "excel" | "csv" | "google_sheets") || "excel";

    const results = await bulkParseJobDescriptions(req.files, access, { source });

    await logJobDescriptionAuditEvent(req, {
      action: "BULK_PARSE",
      module: "JOB_DESCRIPTION",
      description: `Bulk parsed ${results.length} job descriptions from ${source}`,
      entityId: "bulk",
      metadata: { source, count: results.length },
    });

    res.status(200).json({
      success: true,
      message: `Bulk parsed ${results.length} job descriptions`,
      total: results.length,
      results,
    });
  } catch (error: unknown) {
    forwardError(next, error);
  }
};

export const getBulkParseStatusController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobDescriptionAccessContext(req, res);
  if (!access) return;

  try {
    const { batchId } = req.params;

    const jds = await JobDescription.find({ batchId }).sort({ createdAt: -1 });

    if (jds.length === 0) {
      res.status(404).json({
        success: false,
        message: "Batch not found",
      });
      return;
    }

    const status = jds.map((jd) => ({
      jobDescriptionId: jd._id.toString(),
      jobTitle: jd.jobTitle,
      parsingStatus: jd.parsingStatus,
      source: jd.source,
      createdAt: jd.createdAt,
    }));

    res.status(200).json({
      success: true,
      message: "Batch status retrieved successfully",
      batchId,
      total: jds.length,
      results: status,
    });
  } catch (error: unknown) {
    forwardError(next, error);
  }
};

export const bulkParseRetryController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  const access = getJobDescriptionAccessContext(req, res);
  if (!access) return;

  try {
    const { batchId } = req.params;

    const jds = await JobDescription.find({ batchId, parsingStatus: "failed" });

    if (jds.length === 0) {
      res.status(404).json({
        success: false,
        message: "No failed job descriptions found in this batch",
      });
      return;
    }

    const { parseJobDescription } = await import("../services/jdParsing.service");

    for (const jd of jds) {
      const text = jd.rawJdText || "";
      const parsed = await parseJobDescription({ text });

      await updateJobDescription(jd._id.toString(), {
        ...parsed.fields,
        rawJdText: parsed.rawJdText,
        source: jd.source,
        parsingStatus: parsed.parsingStatus,
        rawJdFile: jd.rawJdFile,
      }, access);
    }

    res.status(200).json({
      success: true,
      message: `Retried parsing for ${jds.length} failed job descriptions`,
      retryCount: jds.length,
    });
  } catch (error: unknown) {
    forwardError(next, error);
  }
};

export const googleSheetsImportController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const access = getJobDescriptionAccessContext(req, res);
    if (!access) return;

    const { spreadsheetUrl, columnMapping, source } = req.body;

    // Initialize Google Sheets service with backend auth
    const sheetsService = new GoogleSheetsService();

    // Fetch rows from the spreadsheet
    const rows = await sheetsService.fetchSpreadsheetRows(spreadsheetUrl);

    if (!rows || rows.length === 0) {
      res.status(400).json({
        success: false,
        message: "No data found in the spreadsheet",
      });
      return;
    }

    // If column mapping is provided, use it; otherwise, auto-detect from headers
    let mapping = columnMapping;
    if (!mapping && rows.length > 0) {
      // First row is header, map columns by position
      const headers = rows[0];
      mapping = {};
      // Map common JD fields by header name (case-insensitive)
      const fieldNames = [
        "job title",
        "experience",
        "location",
        "skills",
        "description",
        "responsibilities",
        "salary",
      ];
      headers.forEach((header: string, index: number) => {
        const lower = header.toLowerCase().trim();
        fieldNames.forEach((field, i) => {
          if (lower.includes(field)) {
            mapping![field as keyof typeof mapping] = i;
          }
        });
      });
    }

    if (!mapping || Object.keys(mapping).length === 0) {
      res.status(400).json({
        success: false,
        message: "Column mapping is required",
      });
      return;
    }

    // Map spreadsheet rows to JD inputs
    const jdInputs = rows
      .slice(1) // Skip header row
      .filter((row: string[]) => row.length > 0)
      .map((row: string[], index: number) => {
        const mapped: Record<string, unknown> = {};
        Object.entries(mapping).forEach(([field, colIndex]) => {
          if (colIndex !== undefined && colIndex < row.length) {
            mapped[field] = row[colIndex].trim();
          }
        });
        return {
          ...mapped,
          rawJdText: row.join("\n"),
          source,
          parsingStatus: "pending",
        };
      });

    if (jdInputs.length === 0) {
      res.status(400).json({
        success: false,
        message: "No valid job description rows found",
      });
      return;
    }

    // Bulk parse the job descriptions
    const files = []; // Empty files array since we're not uploading files
    const results = await bulkParseJobDescriptions(files, access, { source });

    await logAuditEvent(req, {
      action: "GOOGLE_SHEETS_IMPORT",
      module: "JOB_DESCRIPTION",
      description: `Imported ${jdInputs.length} job descriptions from Google Sheets`,
      entityId: "google_sheets",
      metadata: {
        source,
        rowCount: jdInputs.length,
        mapping: JSON.stringify(mapping),
      },
    });

    res.status(200).json({
      success: true,
      message: `Imported ${jdInputs.length} job descriptions from Google Sheets`,
      imported: jdInputs.length,
      skipped: 0,
      failed: 0,
      batchId: results.length > 0 ? results[0].batchId : undefined,
      mapping,
    });
  } catch (error: unknown) {
    next(error);
  }
};