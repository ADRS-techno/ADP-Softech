
import { Request, Response } from "express";
import { loginUser, createRecruiter } from "../services/auth.service";
import { logAuditEvent } from "../middleware/auditLog.middleware";
import type { AuthRequest } from "../middleware/auth.middleware";
import { clearAuthCookie, setAuthCookie } from "../utils/authCookie";

// Login controller
export const loginController = async (
  req: Request,
  res: Response
): Promise<void> => {
  try {
    const result = await loginUser(req.body);

    const auditRequest = Object.assign(req, {
      user: {
        _id: result.user.id.toString(),
        name: result.user.name,
        email: result.user.email,
      },
    });
    await logAuditEvent(auditRequest, {
      action: "LOGIN",
      module: "AUTH",
      description: "User logged in successfully",
    });

    setAuthCookie(res, result.token);
    res.status(200).json({
      success: true,
      message: "Login successful",
      data: result,
    });
  } catch (error: unknown) {
    const isAuthenticationError =
      error instanceof Error &&
      (error.message === "Invalid email or password" ||
        error.message === "Your account is inactive or suspended");
    const message = isAuthenticationError
      ? error.message
      : "Something went wrong";

    res.status(isAuthenticationError ? 401 : 500).json({
      success: false,
      message,
    });
  }
};

// Logout controller
export const logoutController = (_req: Request, res: Response): void => {
  clearAuthCookie(res);
  res.status(200).json({ success: true, message: "Logout successful" });
};

// Create Recruiter controller
export const createRecruiterController = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const recruiter = await createRecruiter(req.body);

    const authenticatedUser = req.user;
    if (authenticatedUser) {
      const auditRequest = Object.assign(req, {
        user: { _id: authenticatedUser.userId },
      });

      try {
        await logAuditEvent(auditRequest, {
          action: "CREATE",
          module: "USER",
          description: "Recruiter created successfully",
          entityId: recruiter.id.toString(),
          metadata: { roleId: recruiter.roleId?.toString() },
        });
      } finally {
        req.user = authenticatedUser;
      }
    }

    res.status(201).json({
      success: true,
      message: "Recruiter created successfully",
      data: recruiter,
    });
  } catch (error: unknown) {
    const isDuplicateEmail =
      (error instanceof Error &&
        error.message === "Email is already registered") ||
      (typeof error === "object" &&
        error !== null &&
        "code" in error &&
        error.code === 11000);
    const isInvalidRole =
      error instanceof Error && error.message === "Recruiter role was not found";
    const statusCode = isDuplicateEmail ? 409 : isInvalidRole ? 400 : 500;
    const message = isDuplicateEmail
      ? "Email is already registered"
      : isInvalidRole
        ? error instanceof Error
          ? error.message
          : "Invalid recruiter role"
        : "Failed to create recruiter";

    res.status(statusCode).json({
      success: false,
      message,
    });
  }
};
