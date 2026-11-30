
import { z } from "zod";

export const createWebsiteContentSchema = z.object({
  pageName: z
    .string()
    .trim()
    .min(2, "Page name must be at least 2 characters")
    .max(100, "Page name cannot exceed 100 characters"),

  slug: z
    .string()
    .trim()
    .min(2, "Slug must be at least 2 characters")
    .max(150, "Slug cannot exceed 150 characters")
    .regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/, "Slug must contain lowercase letters, numbers, and hyphens only"),

  title: z
    .string()
    .trim()
    .min(2, "Title must be at least 2 characters")
    .max(200, "Title cannot exceed 200 characters"),

  content: z
    .string()
    .trim()
    .min(1, "Content is required"),

  metaTitle: z
    .string()
    .trim()
    .max(200, "Meta title cannot exceed 200 characters")
    .optional(),

  metaDescription: z
    .string()
    .trim()
    .max(500, "Meta description cannot exceed 500 characters")
    .optional(),

  status: z
    .enum(["draft", "published", "archived"])
    .optional(),
});

export const updateWebsiteContentSchema = createWebsiteContentSchema
  .partial()
  .refine((data) => Object.keys(data).length > 0, {
    message: "At least one field is required for update",
  });
