import type { Request, Response, NextFunction } from "express";
import { getAuditLogs } from "../services/auditLog.service";
import type { AuditAction, AuditModule } from "../models/AuditLog";

const auditModules: readonly AuditModule[] = [
  "AUTH",
  "USER",
  "ROLE",
  "CLIENT",
  "JOB",
  "CANDIDATE",
  "APPLICATION",
  "RESUME",
  "SETTINGS",
  "WEBSITE_CONTENT",
  "REPORTS",
  "ATS",
  "OTHER",
];

const auditActions: readonly AuditAction[] = [
  "CREATE",
  "UPDATE",
  "DELETE",
  "LOGIN",
  "LOGOUT",
  "STATUS_CHANGE",
  "UPLOAD",
  "DOWNLOAD",
];

const queryString = (value: unknown): string | undefined =>
  typeof value === "string" && value.trim() ? value.trim() : undefined;

const queryInteger = (
  value: unknown,
  fallback: number,
  maximum?: number
): number => {
  const parsed = Number(queryString(value));
  if (!Number.isSafeInteger(parsed)) return fallback;

  const integer = Math.max(1, parsed);
  return maximum === undefined ? integer : Math.min(maximum, integer);
};

const queryDate = (value: unknown, endOfDay = false): Date | undefined => {
  const dateValue = queryString(value);
  if (!dateValue) return undefined;

  const date = new Date(dateValue);
  if (Number.isNaN(date.getTime())) return undefined;
  if (endOfDay && /^\d{4}-\d{2}-\d{2}$/.test(dateValue)) {
    date.setUTCHours(23, 59, 59, 999);
  }
  return date;
};

export const getAuditLogsController = async (
  req: Request,
  res: Response,
  next: NextFunction
): Promise<void> => {
  try {
    const page = queryInteger(req.query.page, 1);
    const limit = queryInteger(req.query.limit, 10, 100);

    const moduleValue = queryString(req.query.module);
    const actionValue = queryString(req.query.action);
    const module = auditModules.find((value) => value === moduleValue);
    const action = auditActions.find((value) => value === actionValue);
    const user = queryString(req.query.user);

    const result = await getAuditLogs({
      page,
      limit,
      module,
      action,
      user,
      startDate: queryDate(req.query.startDate),
      endDate: queryDate(req.query.endDate, true),
    });

    res.status(200).json({
      success: true,
      message: "Audit logs fetched successfully",
      ...result,
    });
  } catch (error: unknown) {
    next(error);
  }
};
