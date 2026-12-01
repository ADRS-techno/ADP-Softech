import type { NextFunction, Response } from "express";
import type { AuthRequest } from "../middleware/auth.middleware";
import { createAuditLog } from "../services/auditLog.service";
import {
  addATSRecruiterNote,
  getATSAnalysisForApplication,
  getATSAnalysisHistory,
  getATSConfiguration,
  getATSResults,
  overrideATSAssessment,
  queueATSRetry,
  reprocessATSAnalysis,
  requestATSAnalysis,
  updateATSConfiguration,
} from "../services/ats.service";
import type { ATSResultsQuery } from "../validators/ats.validator";

const auditATSAction = async (
  req: AuthRequest,
  action: "CREATE" | "UPDATE",
  description: string,
  entityId: string,
  metadata?: Record<string, unknown>
): Promise<void> => {
  await createAuditLog({
    user: req.user?.userId,
    action,
    module: "ATS",
    description,
    entityId,
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
    metadata,
  });
};

const getPage = (value: unknown, fallback: number): number =>
  typeof value === "string" ? Number(value) : fallback;

const requireAccess = (req: AuthRequest, res: Response): boolean => {
  if (req.user) return true;
  res.status(401).json({
    success: false,
    message: "Unauthorized access",
  });
  return false;
};

export const initiateATSAnalysisController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!requireAccess(req, res)) return;
  try {
    const applicationId = String(req.params.applicationId);
    const result = await requestATSAnalysis(applicationId, req.user!);
    if (result.created) {
      await auditATSAction(
        req,
        "CREATE",
        "ATS analysis initiated",
        result.analysis._id.toString(),
        { applicationId }
      );
    }

    res.status(result.created ? 202 : 200).json({
      success: true,
      message: result.created
        ? "ATS analysis queued successfully"
        : "Current ATS analysis returned",
      analysis: result.analysis,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const getATSAnalysisController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!requireAccess(req, res)) return;
  try {
    const analysis = await getATSAnalysisForApplication(
      String(req.params.applicationId),
      req.user!
    );
    res.status(200).json({
      success: true,
      message: "ATS analysis fetched successfully",
      analysis,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const getATSAnalysisHistoryController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!requireAccess(req, res)) return;
  try {
    const history = await getATSAnalysisHistory(
      String(req.params.applicationId),
      req.user!,
      getPage(req.query.page, 1),
      getPage(req.query.limit, 20)
    );
    res.status(200).json({
      success: true,
      message: "ATS analysis history fetched successfully",
      ...history,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const getATSResultsController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!requireAccess(req, res)) return;
  try {
    const query = req.query as unknown as ATSResultsQuery;
    const results = await getATSResults(
      {
        ...query,
        page: Number(query.page ?? 1),
        limit: Number(query.limit ?? 20),
      },
      req.user!
    );
    res.status(200).json({
      success: true,
      message: "ATS results fetched successfully",
      ...results,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const retryATSAnalysisController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!requireAccess(req, res)) return;
  try {
    const applicationId = String(req.params.applicationId);
    const result = await queueATSRetry(applicationId, req.user!);
    if (result.created) {
      await auditATSAction(
        req,
        "UPDATE",
        "Failed ATS analysis retry requested",
        result.analysis._id.toString(),
        { applicationId }
      );
    }
    res.status(result.created ? 202 : 200).json({
      success: true,
      message: result.created
        ? "ATS analysis retry queued successfully"
        : "ATS analysis is already queued",
      analysis: result.analysis,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const reprocessATSAnalysisController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!requireAccess(req, res)) return;
  try {
    const applicationId = String(req.params.applicationId);
    const result = await reprocessATSAnalysis(applicationId, req.user!);
    if (result.created) {
      await auditATSAction(
        req,
        "UPDATE",
        "ATS analysis reprocessing requested",
        result.analysis._id.toString(),
        { applicationId }
      );
    }
    res.status(result.created ? 202 : 200).json({
      success: true,
      message: result.created
        ? "ATS analysis reprocessing queued successfully"
        : "ATS analysis is already queued",
      analysis: result.analysis,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const addATSRecruiterNoteController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!requireAccess(req, res)) return;
  try {
    const applicationId = String(req.params.applicationId);
    const analysis = await addATSRecruiterNote(
      applicationId,
      req.user!.userId,
      req.body.note,
      req.user!
    );
    await auditATSAction(
      req,
      "UPDATE",
      "Recruiter added an ATS analysis note",
      analysis._id.toString(),
      { applicationId }
    );
    res.status(201).json({
      success: true,
      message: "ATS recruiter note added successfully",
      analysis,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const overrideATSAssessmentController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!requireAccess(req, res)) return;
  try {
    const analysis = await overrideATSAssessment(
      String(req.params.analysisId),
      req.user!.userId,
      req.body,
      req.user!
    );
    await auditATSAction(
      req,
      "UPDATE",
      "Recruiter overrode the ATS assessment",
      analysis._id.toString(),
      {
        decision: req.body.decision,
        score: req.body.score,
      }
    );
    res.status(200).json({
      success: true,
      message: "ATS recruiter assessment saved successfully",
      analysis,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const getATSConfigurationController = async (
  _req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const configuration = await getATSConfiguration();
    res.status(200).json({
      success: true,
      configuration,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const updateATSConfigurationController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const configuration = await updateATSConfiguration(req.body);
    await auditATSAction(
      req,
      "UPDATE",
      "ATS scoring configuration changed",
      "system-settings",
      {
        weights: configuration.weights,
        scoreBands: configuration.scoreBands,
      }
    );
    res.status(200).json({
      success: true,
      message: "ATS configuration updated successfully",
      configuration,
    });
  } catch (error: unknown) {
    next(error);
  }
};
