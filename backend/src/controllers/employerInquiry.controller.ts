import type { NextFunction, Request, Response } from "express";
import { createAuditLog } from "../services/auditLog.service";
import { createEmployerInquiry } from "../services/employerInquiry.service";
import type { EmployerInquiryInput } from "../validators/employerInquiry.validator";

export const createEmployerInquiryController = async (
  req: Request<unknown, unknown, EmployerInquiryInput>,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const inquiry = await createEmployerInquiry(req.body);
    await createAuditLog({
      action: "CREATE",
      module: "INQUIRY",
      description: "Public employer inquiry submitted",
      entityId: inquiry._id.toString(),
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });

    res.status(201).json({
      success: true,
      message: "Employer inquiry received successfully",
      inquiry: {
        id: inquiry._id,
        receivedAt: inquiry.createdAt,
        status: inquiry.status,
      },
    });
  } catch (error: unknown) {
    next(error);
  }
};
