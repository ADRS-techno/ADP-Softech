import type { NextFunction, Request, Response } from "express";
import { createAuditLog } from "../services/auditLog.service";
import { createContactInquiry } from "../services/contactInquiry.service";
import type { ContactInquiryInput } from "../validators/contactInquiry.validator";
import {
  listContactInquiries,
  updateContactInquiryStatus,
} from "../services/contactInquiry.service";
import type { AuthRequest } from "../middleware/auth.middleware";
import { notifyInternalRecipients } from "../services/notification.service";

export const createContactInquiryController = async (
  req: Request<unknown, unknown, ContactInquiryInput>,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const inquiry = await createContactInquiry(req.body);
    await createAuditLog({
      action: "CREATE",
      module: "INQUIRY",
      description: "Public contact inquiry submitted",
      entityId: inquiry._id.toString(),
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
    });
    const notificationStatus = await notifyInternalRecipients({
      subject: `New contact inquiry from ${inquiry.name}`,
      text: [
        `Inquiry: ${inquiry._id.toString()}`,
        `Name: ${inquiry.name}`,
        `Email: ${inquiry.email}`,
        "",
        inquiry.message,
      ].join("\n"),
    });

    res.status(201).json({
      success: true,
      message: "Contact inquiry received successfully",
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

export const listContactInquiriesController = async (
  _req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const inquiries = await listContactInquiries();
    res.status(200).json({ success: true, inquiries });
  } catch (error: unknown) {
    next(error);
  }
};

export const updateContactInquiryStatusController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  try {
    const inquiry = await updateContactInquiryStatus(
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
      description: "Contact inquiry status updated",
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
