import type { NextFunction, Request, Response } from "express";
import { createAuditLog } from "../services/auditLog.service";
import { createEmployerInquiry } from "../services/employerInquiry.service";
import type { EmployerInquiryInput } from "../validators/employerInquiry.validator";
import {
  listEmployerInquiries,
  updateEmployerInquiryStatus,
} from "../services/employerInquiry.service";
import type { AuthRequest } from "../middleware/auth.middleware";
import { notifyInternalRecipients } from "../services/notification.service";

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
    const notificationStatus = await notifyInternalRecipients({
      subject: `New employer hiring inquiry: ${inquiry.jobTitle}`,
      text: [
        `Inquiry: ${inquiry._id.toString()}`,
        `Company: ${inquiry.companyName}`,
        `Contact: ${inquiry.contactPerson} <${inquiry.email}>`,
        `Role: ${inquiry.jobTitle}`,
        `Positions: ${inquiry.positions}`,
        `Location: ${inquiry.location}`,
      ].join("\n"),
    });

    res.status(201).json({
      success: true,
      message: "Employer inquiry received successfully",
      notificationStatus,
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

export const listEmployerInquiriesController = async (
  _req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const inquiries = await listEmployerInquiries();
    res.status(200).json({ success: true, inquiries });
  } catch (error: unknown) {
    next(error);
  }
};

export const updateEmployerInquiryStatusController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const inquiry = await updateEmployerInquiryStatus(
      String(req.params.id),
      req.body.status,
    );
    if (!inquiry) {
      res.status(404).json({ success: false, message: "Inquiry not found" });
      return;
    }

    await createAuditLog({
      user: req.user?.userId,
      action: "UPDATE",
      module: "INQUIRY",
      description: "Employer inquiry status updated",
      entityId: inquiry._id.toString(),
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
      metadata: { status: inquiry.status },
    });

    res.status(200).json({ success: true, inquiry });
  } catch (error: unknown) {
    next(error);
  }
};
