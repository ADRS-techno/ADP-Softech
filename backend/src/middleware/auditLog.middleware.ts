import type { Request } from "express";
import { createAuditLog } from "../services/auditLog.service";
import type { AuditAction, AuditModule } from "../models/AuditLog";

interface AuditLogOptions {
  action: AuditAction;
  module: AuditModule;
  description: string;
  entityId?: string;
  metadata?: Record<string, unknown>;
}

export const logAuditEvent = async (
  req: Request,
  options: AuditLogOptions
): Promise<void> => {
  const user = (req as any).user;

  await createAuditLog({
    user: user?._id?.toString(),
    userName: user?.name,
    userEmail: user?.email,
    action: options.action,
    module: options.module,
    description: options.description,
    entityId: options.entityId,
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
    metadata: options.metadata,
  });
};