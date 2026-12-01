import AuditLog, { AuditAction, AuditModule } from "../models/AuditLog";

interface CreateAuditLogData {
  user?: string;
  userName?: string;
  userEmail?: string;
  action: AuditAction;
  module: AuditModule;
  description: string;
  entityId?: string;
  ipAddress?: string;
  userAgent?: string;
  metadata?: Record<string, unknown>;
}

export const createAuditLog = async (data: CreateAuditLogData) => {
  try {
    return await AuditLog.create(data);
  } catch (error) {
    console.error("Audit log creation failed:", error);
    return null;
  }
};

export const getAuditLogs = async (filters: {
  page?: number;
  limit?: number;
  module?: AuditModule;
  action?: AuditAction;
  user?: string;
  startDate?: Date;
  endDate?: Date;
}) => {
  const {
    page = 1,
    limit = 10,
    module,
    action,
    user,
    startDate,
    endDate,
  } = filters;

  const query: Record<string, unknown> = {};

  if (module) query.module = module;
  if (action) query.action = action;
  if (user) query.user = user;

  if (startDate || endDate) {
    query.createdAt = {
      ...(startDate && { $gte: startDate }),
      ...(endDate && { $lte: endDate }),
    };
  }

  const skip = (page - 1) * limit;

  const [logs, total] = await Promise.all([
    AuditLog.find(query)
      .populate("user", "name email role")
      .sort({ createdAt: -1 })
      .skip(skip)
      .limit(limit)
      .lean(),

    AuditLog.countDocuments(query),
  ]);

  return {
    logs,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};