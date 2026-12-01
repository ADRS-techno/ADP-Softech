
import mongoose from "mongoose";
import type { Request, Response } from "express";
import type { AuthRequest } from "../middleware/auth.middleware";
import { logAuditEvent } from "../middleware/auditLog.middleware";
import {
  getAllRecruiters,
  getRecruiterById,
  updateRecruiter,
  updateRecruiterStatus,
  resetRecruiterPassword,
} from "../services/user.service";

const validateRecruiterId = (recruiterId: string, res: Response): boolean => {
  if (!mongoose.Types.ObjectId.isValid(recruiterId)) {
    res.status(400).json({
      success: false,
      message: "Invalid recruiter ID",
    });
    return false;
  }

  return true;
};

const logRecruiterAuditEvent = async (
  req: AuthRequest,
  options: Parameters<typeof logAuditEvent>[1]
): Promise<void> => {
  const authenticatedUser = req.user;

  if (!authenticatedUser) {
    try {
      await logAuditEvent(req, options);
    } catch (error: unknown) {
      console.error("Recruiter audit logging failed:", error);
    }
    return;
  }

  const auditRequest = Object.assign(req, {
    user: { _id: authenticatedUser.userId },
  });

  try {
    await logAuditEvent(auditRequest, options);
  } catch (error: unknown) {
    console.error("Recruiter audit logging failed:", error);
  } finally {
    req.user = authenticatedUser;
  }
};

// Get all recruiters controller
export const getAllRecruitersController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const recruiters = await getAllRecruiters();

    res.status(200).json({
      success: true,
      message: "Recruiters fetched successfully",
      data: recruiters,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Something went wrong";

    res.status(500).json({
      success: false,
      message,
    });
  }
};
// Get recruiter by ID controller
export const getRecruiterByIdController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const recruiterId = String(req.params.id);
    if (!validateRecruiterId(recruiterId, res)) {
      return;
    }

    const recruiter = await getRecruiterById(recruiterId);

    res.status(200).json({
      success: true,
      message: "Recruiter fetched successfully",
      data: recruiter,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Something went wrong";

    const statusCode =
      message === "Invalid recruiter ID"
        ? 400
        : message === "Recruiter not found"
          ? 404
          : 500;

    res.status(statusCode).json({
      success: false,
      message,
    });
  }
};

// Update recruiter details controller
export const updateRecruiterController = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const recruiterId = String(req.params.id);
    if (!validateRecruiterId(recruiterId, res)) {
      return;
    }

    const recruiter = await updateRecruiter(recruiterId, req.body);

    await logRecruiterAuditEvent(req, {
      action: "UPDATE",
      module: "USER",
      description: "Recruiter updated successfully",
      entityId: recruiter.id.toString(),
      metadata: {
        roleId: recruiter.roleId?.toString(),
      },
    });

    res.status(200).json({
      success: true,
      message: "Recruiter updated successfully",
      data: recruiter,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Something went wrong";

    let statusCode = 500;

    if (message === "Invalid recruiter ID") {
      statusCode = 400;
    } else if (message === "Recruiter not found") {
      statusCode = 404;
    } else if (
      message === "Invalid recruiter role ID" ||
      message === "Recruiter role was not found"
    ) {
      statusCode = 400;
    } else if (
      message === "Email is already registered" ||
      (typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 11000)
    ) {
      statusCode = 409;
    }

    res.status(statusCode).json({
      success: false,
      message,
    });
  }
};

// Change recruiter status controller
export const updateRecruiterStatusController = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const recruiterId = String(req.params.id);
    if (!validateRecruiterId(recruiterId, res)) {
      return;
    }

    const recruiter = await updateRecruiterStatus(
      recruiterId,
      req.body
    );

    await logRecruiterAuditEvent(req, {
      action: "STATUS_CHANGE",
      module: "USER",
      description: "Recruiter status updated successfully",
      entityId: recruiter.id.toString(),
      metadata: { status: recruiter.status },
    });

    res.status(200).json({
      success: true,
      message: "Recruiter status updated successfully",
      data: recruiter,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Something went wrong";

    let statusCode = 500;

    if (message === "Invalid recruiter ID") {
      statusCode = 400;
    } else if (message === "Recruiter not found") {
      statusCode = 404;
    }

    res.status(statusCode).json({
      success: false,
      message,
    });
  }
};
// Reset recruiter password controller
export const resetRecruiterPasswordController = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const recruiterId = String(req.params.id);
    if (!validateRecruiterId(recruiterId, res)) {
      return;
    }

    const recruiter = await resetRecruiterPassword(
      recruiterId,
      req.body.password
    );

    await logRecruiterAuditEvent(req, {
      action: "UPDATE",
      module: "USER",
      description: "Recruiter password reset successfully",
      entityId: recruiter.id.toString(),
    });

    res.status(200).json({
      success: true,
      message: "Recruiter password reset successfully",
      data: recruiter,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Something went wrong";

    let statusCode = 500;

    if (message === "Invalid recruiter ID") {
      statusCode = 400;
    } else if (message === "Recruiter not found") {
      statusCode = 404;
    }

    res.status(statusCode).json({
      success: false,
      message,
    });
  }
};