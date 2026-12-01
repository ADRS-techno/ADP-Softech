
import mongoose from "mongoose";
import type { Response } from "express";
import type { AuthRequest } from "../middleware/auth.middleware";
import { createAuditLog } from "../services/auditLog.service";
import {
  createRole,
  getAllRoles,
  getRoleById,
  updateRole,
  updateRolePermissions,
  deleteRole,
} from "../services/role.service";

// Validate Role ID
const validateRoleId = (roleId: string, res: Response): boolean => {
  if (!mongoose.Types.ObjectId.isValid(roleId)) {
    res.status(400).json({
      success: false,
      message: "Invalid role ID",
    });
    return false;
  }

  return true;
};

const auditRoleChange = async (
  req: AuthRequest,
  action: "CREATE" | "UPDATE" | "DELETE",
  description: string,
  roleId: string,
  metadata?: Record<string, unknown>
): Promise<void> => {
  await createAuditLog({
    user: req.user?.userId,
    action,
    module: "ROLE",
    description,
    entityId: roleId,
    ipAddress: req.ip,
    userAgent: req.get("user-agent"),
    metadata,
  });
};

// Create Role
export const createRoleController = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const role = await createRole(req.body);
    await auditRoleChange(
      req,
      "CREATE",
      "Role created",
      role._id.toString(),
      { permissions: role.permissions }
    );

    res.status(201).json({
      success: true,
      message: "Role created successfully",
      data: role,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Something went wrong";

    const statusCode =
      message === "Role already exists" ? 409 : 500;

    res.status(statusCode).json({
      success: false,
      message,
    });
  }
};

// Get All Roles
export const getAllRolesController = async (
  _req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const roles = await getAllRoles();

    res.status(200).json({
      success: true,
      message: "Roles fetched successfully",
      data: roles,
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

// Get Role By ID
export const getRoleByIdController = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const roleId = String(req.params.id);

    if (!validateRoleId(roleId, res)) {
      return;
    }

    const role = await getRoleById(roleId);

    res.status(200).json({
      success: true,
      message: "Role fetched successfully",
      data: role,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Something went wrong";

    const statusCode =
      message === "Role not found" ? 404 : 500;

    res.status(statusCode).json({
      success: false,
      message,
    });
  }
};

// Update Role
export const updateRoleController = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const roleId = String(req.params.id);

    if (!validateRoleId(roleId, res)) {
      return;
    }

    const role = await updateRole(roleId, req.body);
    await auditRoleChange(
      req,
      "UPDATE",
      "Role details updated",
      role._id.toString(),
      { permissions: role.permissions }
    );

    res.status(200).json({
      success: true,
      message: "Role updated successfully",
      data: role,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Something went wrong";

    let statusCode = 500;

    if (message === "Invalid role ID") {
      statusCode = 400;
    } else if (
      message === "Role not found" ||
      message === "System roles cannot be modified"
    ) {
      statusCode = 404;
    } else if (message === "Role name already exists") {
      statusCode = 409;
    }

    res.status(statusCode).json({
      success: false,
      message,
    });
  }
};

// Update Role Permissions
export const updateRolePermissionsController = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const roleId = String(req.params.id);

    if (!validateRoleId(roleId, res)) {
      return;
    }

    const role = await updateRolePermissions(
      roleId,
      req.body.permissions
    );
    await auditRoleChange(
      req,
      "UPDATE",
      "Role permissions updated",
      role._id.toString(),
      { permissions: role.permissions }
    );

    res.status(200).json({
      success: true,
      message: "Role permissions updated successfully",
      data: role,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Something went wrong";

    let statusCode = 500;

    if (message === "Invalid role ID") {
      statusCode = 400;
    } else if (
      message === "Role not found" ||
      message === "System role permissions cannot be modified"
    ) {
      statusCode = 404;
    }

    res.status(statusCode).json({
      success: false,
      message,
    });
  }
};

// Delete Role
export const deleteRoleController = async (
  req: AuthRequest,
  res: Response
): Promise<void> => {
  try {
    const roleId = String(req.params.id);

    if (!validateRoleId(roleId, res)) {
      return;
    }

    const role = await deleteRole(roleId);
    await auditRoleChange(
      req,
      "DELETE",
      "Role deleted",
      role._id.toString()
    );

    res.status(200).json({
      success: true,
      message: "Role deleted successfully",
      data: role,
    });
  } catch (error) {
    const message =
      error instanceof Error ? error.message : "Something went wrong";

    let statusCode = 500;

    if (message === "Invalid role ID") {
      statusCode = 400;
    } else if (
      message === "Role not found" ||
      message === "System roles cannot be deleted"
    ) {
      statusCode = 404;
    } else if (message === "Role is assigned to one or more users") {
      statusCode = 409;
    }

    res.status(statusCode).json({
      success: false,
      message,
    });
  }
};
