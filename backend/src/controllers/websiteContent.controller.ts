
import mongoose from "mongoose";
import type { NextFunction, Request, Response } from "express";
import * as websiteContentService from "../services/websiteContent.service";
import {
  createWebsiteContentSchema,
  updateWebsiteContentSchema,
} from "../validators/websiteContent.validator";

const notFoundMessages = new Set(["Website page not found"]);

const duplicateMessages = new Set(["Slug already exists"]);

const invalidInputMessages = new Set(["Invalid website content ID"]);

const forwardWebsiteContentError = (
  next: NextFunction,
  error: unknown
): void => {
  if (
    typeof error === "object" &&
    error !== null &&
    "name" in error &&
    (error.name === "CastError" || error.name === "ValidationError")
  ) {
    next(error);
    return;
  }

  if (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    error.code === 11000
  ) {
    next(error);
    return;
  }

  const statusCode =
    error instanceof Error && notFoundMessages.has(error.message)
      ? 404
      : error instanceof Error && duplicateMessages.has(error.message)
        ? 409
        : error instanceof Error && invalidInputMessages.has(error.message)
          ? 400
          : undefined;

  if (statusCode !== undefined && error instanceof Error) {
    next(Object.assign(new Error(error.message), { statusCode }));
    return;
  }

  next(error);
};

// Validate Website Content ID
const validateWebsiteContentId = (
  id: string,
  res: Response
): boolean => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    res.status(400).json({
      success: false,
      message: "Invalid website content ID",
    });
    return false;
  }

  return true;
};

// Create Website Content
export const createWebsiteContentController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const validation = createWebsiteContentSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid website content data",
        errors: validation.error.issues.map((issue) => issue.message),
      });
    }

    const page = await websiteContentService.createWebsiteContent(
      validation.data
    );

    return res.status(201).json({
      success: true,
      message: "Website page created successfully",
      page,
    });
  } catch (error: unknown) {
    forwardWebsiteContentError(next, error);
  }
};

// Get All Website Contents
export const getAllWebsiteContentsController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const pages = await websiteContentService.getAllWebsiteContents();

    return res.status(200).json({
      success: true,
      total: pages.length,
      pages,
    });
  } catch (error: unknown) {
    forwardWebsiteContentError(next, error);
  }
};

// Get Website Content By ID
export const getWebsiteContentByIdController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = String(req.params.id);

    if (!validateWebsiteContentId(id, res)) {
      return;
    }

    const page = await websiteContentService.getWebsiteContentById(id);

    return res.status(200).json({
      success: true,
      page,
    });
  } catch (error: unknown) {
    forwardWebsiteContentError(next, error);
  }
};

// Update Website Content
export const updateWebsiteContentController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = String(req.params.id);

    if (!validateWebsiteContentId(id, res)) {
      return;
    }

    const validation = updateWebsiteContentSchema.safeParse(req.body);

    if (!validation.success) {
      return res.status(400).json({
        success: false,
        message: "Invalid website content update data",
        errors: validation.error.issues.map((issue) => issue.message),
      });
    }

    const page = await websiteContentService.updateWebsiteContent(
      id,
      validation.data
    );

    return res.status(200).json({
      success: true,
      message: "Website page updated successfully",
      page,
    });
  } catch (error: unknown) {
    forwardWebsiteContentError(next, error);
  }
};

// Update Website Content Status
export const updateWebsiteContentStatusController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = String(req.params.id);

    if (!validateWebsiteContentId(id, res)) {
      return;
    }

    const { status } = req.body;

    if (!["draft", "published", "archived"].includes(status)) {
      return res.status(400).json({
        success: false,
        message: "Invalid website page status",
      });
    }

    const page = await websiteContentService.updateWebsiteContentStatus(
      id,
      status
    );

    return res.status(200).json({
      success: true,
      message: "Website page status updated successfully",
      page,
    });
  } catch (error: unknown) {
    forwardWebsiteContentError(next, error);
  }
};

// Delete Website Content
export const deleteWebsiteContentController = async (
  req: Request,
  res: Response,
  next: NextFunction
) => {
  try {
    const id = String(req.params.id);

    if (!validateWebsiteContentId(id, res)) {
      return;
    }

    const page = await websiteContentService.deleteWebsiteContent(id);

    return res.status(200).json({
      success: true,
      message: "Website page deleted successfully",
      page,
    });
  } catch (error: unknown) {
    forwardWebsiteContentError(next, error);
  }
};
