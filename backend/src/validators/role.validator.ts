import { z } from "zod";
import { AVAILABLE_PERMISSIONS } from "../models/Role";

// Create Role validation
export const createRoleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(2, "Role name must be at least 2 characters")
    .max(50, "Role name cannot exceed 50 characters"),

  description: z
    .string()
    .trim()
    .max(200, "Description cannot exceed 200 characters")
    .optional(),

  permissions: z
    .array(z.enum(AVAILABLE_PERMISSIONS))
    .default([]),
});

// Update Role validation
export const updateRoleSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(2, "Role name must be at least 2 characters")
      .max(50, "Role name cannot exceed 50 characters")
      .optional(),

    description: z
      .string()
      .trim()
      .max(200, "Description cannot exceed 200 characters")
      .optional(),

    permissions: z
      .array(z.enum(AVAILABLE_PERMISSIONS))
      .optional(),
  })
  .refine(
    (data) => Object.keys(data).length > 0,
    "At least one field must be provided for update"
  );

// Update Role Permissions validation
export const updateRolePermissionsSchema = z.object({
  permissions: z
    .array(z.enum(AVAILABLE_PERMISSIONS)),
});