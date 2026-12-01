import mongoose from "mongoose";
import Role, { type Permission } from "../models/Role";
import User from "../models/User";

// Create a new role
export const createRole = async (data: {
  name: string;
  description?: string;
  permissions?: Permission[];
}) => {
  const existingRole = await Role.findOne({
    name: { $regex: `^${data.name}$`, $options: "i" },
  });

  if (existingRole) {
    throw new Error("Role already exists");
  }

  const role = await Role.create({
    name: data.name,
    description: data.description ?? "",
    permissions: data.permissions ?? [],
    isSystemRole: false,
  });

  return role;
};

// Get all roles
export const getAllRoles = async () => {
  return Role.find().sort({ createdAt: -1 });
};

// Get role by ID
export const getRoleById = async (roleId: string) => {
  if (!mongoose.Types.ObjectId.isValid(roleId)) {
    throw new Error("Invalid role ID");
  }

  const role = await Role.findById(roleId);

  if (!role) {
    throw new Error("Role not found");
  }

  return role;
};

// Update role details
export const updateRole = async (
  roleId: string,
  data: {
    name?: string;
    description?: string;
    permissions?: Permission[];
  }
) => {
  if (!mongoose.Types.ObjectId.isValid(roleId)) {
    throw new Error("Invalid role ID");
  }

  const role = await Role.findById(roleId);

  if (!role) {
    throw new Error("Role not found");
  }

  if (role.isSystemRole) {
    throw new Error("System roles cannot be modified");
  }

  if (data.name) {
    const existingRole = await Role.findOne({
      name: { $regex: `^${data.name}$`, $options: "i" },
      _id: { $ne: roleId },
    });

    if (existingRole) {
      throw new Error("Role name already exists");
    }
  }

  if (data.name !== undefined) role.name = data.name;
  if (data.description !== undefined) role.description = data.description;
  if (data.permissions !== undefined) role.permissions = data.permissions;

  await role.save();

  return role;
};

// Update role permissions
export const updateRolePermissions = async (
  roleId: string,
  permissions: Permission[]
) => {
  if (!mongoose.Types.ObjectId.isValid(roleId)) {
    throw new Error("Invalid role ID");
  }

  const role = await Role.findById(roleId);

  if (!role) {
    throw new Error("Role not found");
  }

  if (role.isSystemRole) {
    throw new Error("System role permissions cannot be modified");
  }

  role.permissions = permissions;
  await role.save();

  return role;
};

// Delete role
export const deleteRole = async (roleId: string) => {
  if (!mongoose.Types.ObjectId.isValid(roleId)) {
    throw new Error("Invalid role ID");
  }

  const role = await Role.findById(roleId);

  if (!role) {
    throw new Error("Role not found");
  }

  if (role.isSystemRole) {
    throw new Error("System roles cannot be deleted");
  }

  const assignedUser = await User.exists({ roleId: role._id });
  if (assignedUser) {
    throw new Error("Role is assigned to one or more users");
  }

  await Role.findByIdAndDelete(roleId);

  return role;
};