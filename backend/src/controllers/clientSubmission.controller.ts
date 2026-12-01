import type { NextFunction, Response } from "express";
import type { AuthRequest } from "../middleware/auth.middleware";
import { createAuditLog } from "../services/auditLog.service";
import {
  createClientSubmission,
  getClientSubmissions,
  updateClientSubmission,
} from "../services/clientSubmission.service";
import type { ClientSubmissionStatus } from "../models/ClientSubmission";

const requireAccess = (req: AuthRequest, res: Response): boolean => {
  if (req.user) return true;
  res.status(401).json({
    success: false,
    message: "Unauthorized access",
  });
  return false;
};

const auditSubmission = async (
  req: AuthRequest,
  action: "CREATE" | "UPDATE",
  description: string,
  submissionId: string
): Promise<void> => {
  await createAuditLog({
    user: req.user?.userId,
    action,
    module: "APPLICATION",
    description,
    entityId: submissionId,
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
  });
};

export const createClientSubmissionController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!requireAccess(req, res)) return;
  try {
    const submission = await createClientSubmission(
      String(req.params.id),
      req.user!.userId,
      req.user!
    );
    await auditSubmission(
      req,
      "CREATE",
      "Candidate submitted to client",
      submission._id.toString()
    );
    res.status(201).json({
      success: true,
      message: "Candidate submitted to client successfully",
      submission,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const getClientSubmissionsController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!requireAccess(req, res)) return;
  try {
    const result = await getClientSubmissions(
      String(req.params.id),
      req.user!,
      Number(req.query.page ?? 1),
      Number(req.query.limit ?? 20)
    );
    res.status(200).json({
      success: true,
      message: "Client submission history fetched successfully",
      ...result,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const updateClientSubmissionController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!requireAccess(req, res)) return;
  try {
    const submission = await updateClientSubmission(
      String(req.params.submissionId),
      {
        status: req.body.status as ClientSubmissionStatus,
        feedback: req.body.feedback,
      },
      req.user!.userId,
      req.user!
    );
    await auditSubmission(
      req,
      "UPDATE",
      "Client submission feedback or status updated",
      submission._id.toString()
    );
    res.status(200).json({
      success: true,
      message: "Client submission updated successfully",
      submission,
    });
  } catch (error: unknown) {
    next(error);
  }
};
