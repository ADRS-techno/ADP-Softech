
import mongoose from "mongoose";
import type { Request, Response, NextFunction } from "express";
import jwt from "jsonwebtoken";
import { env } from "../config/env";
import User, { type UserRole } from "../models/User";
import Role, { type Permission } from "../models/Role";

const isUserRole = (role: unknown): role is UserRole =>
  role === "super_admin" || role === "recruiter";

const DEFAULT_RECRUITER_PERMISSIONS: Permission[] = [
  "jobs.view",
  "jobs.create",
  "jobs.edit",
  "jobs.delete",
  "candidates.view",
  "candidates.create",
  "candidates.edit",
  "applications.view",
  "applications.edit",
  "applications.change_status",
  "reports.view",
  "reports.export",
];

// Custom request type
export interface AuthRequest extends Request {
  user?: {
    userId: string;
    role: UserRole;
    permissions: Permission[];
  };
}

// Authentication middleware
export const authMiddleware = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  // 1. Get token from request header
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    res.status(401).json({
      success: false,
      message: "Authentication token is required",
    });
    return;
  }

  const bearerTokenMatch =
    /^Bearer +([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/i.exec(
      authHeader
    );

  if (!bearerTokenMatch) {
    res.status(401).json({
      success: false,
      message: "Invalid authentication token",
    });
    return;
  }

  // 2. Verify token
  let decoded: string | jwt.JwtPayload;
  try {
    decoded = jwt.verify(bearerTokenMatch[1], env.JWT_SECRET);
  } catch {
    res.status(401).json({
      success: false,
      message: "Invalid or expired token",
    });
    return;
  }

  if (
    typeof decoded === "string" ||
    typeof decoded.userId !== "string" ||
    !mongoose.Types.ObjectId.isValid(decoded.userId) ||
    !isUserRole(decoded.role)
  ) {
    res.status(401).json({
      success: false,
      message: "Invalid authentication token",
    });
    return;
  }

  const user = await User.findById(decoded.userId).select("status role roleId");

  if (
    !user ||
    user.status !== "active" ||
    user.role !== decoded.role
  ) {
    res.status(401).json({
      success: false,
      message: "User account is inactive or unavailable",
    });
    return;
  }

  const assignedRole = user.role === "recruiter" && user.roleId
    ? await Role.findById(user.roleId).select("permissions")
    : null;

  // 4. Attach user details to request
  req.user = {
    userId: decoded.userId,
    role: user.role,
    permissions:
      user.role === "super_admin"
        ? []
        : user.roleId
          ? assignedRole?.permissions ?? []
          : DEFAULT_RECRUITER_PERMISSIONS,
  };

  // 5. Allow request to continue
  next();
};
