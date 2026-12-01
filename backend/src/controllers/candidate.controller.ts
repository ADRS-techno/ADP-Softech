import { Response } from "express";
import { createCandidate } from "../services/candidate.service";
import { logAuditEvent } from "../middleware/auditLog.middleware";
import type { AuthRequest } from "../middleware/auth.middleware";

const logCandidateCreation = async (
  req: AuthRequest,
  entityId: string
): Promise<void> => {
  const options: Parameters<typeof logAuditEvent>[1] = {
    action: "CREATE",
    module: "CANDIDATE",
    description: "Candidate created successfully",
    entityId,
  };
  const authenticatedUser = req.user;

  if (!authenticatedUser) {
    await logAuditEvent(req, options);
    return;
  }

  const auditRequest = Object.assign(req, {
    user: { _id: authenticatedUser.userId },
  });

  try {
    await logAuditEvent(auditRequest, options);
  } finally {
    req.user = authenticatedUser;
  }
};

export const createCandidateController = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const candidate = await createCandidate(req.body);
    await logCandidateCreation(req, candidate._id.toString());

    res.status(201).json({
      success: true,
      message: "Candidate created successfully",
      candidate: {
        id: candidate._id,
        fullName: candidate.fullName,
        email: candidate.email,
        expiresAt: candidate.expiresAt,
      },
    });
  } catch (error: unknown) {
    const isDuplicateCandidate =
      (error instanceof Error &&
        error.message ===
          "Candidate already exists with this email or mobile number") ||
      (typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 11000);

    res.status(isDuplicateCandidate ? 409 : 400).json({
      success: false,
      message: isDuplicateCandidate
        ? "Candidate already exists with this email or mobile number"
        : error instanceof Error
          ? error.message
          : "Invalid candidate submission",
    });
  }
};