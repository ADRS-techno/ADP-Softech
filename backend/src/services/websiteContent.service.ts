
import mongoose from "mongoose";
import WebsiteContent from "../models/WebsiteContent";

// Validate Website Content ID
const validateWebsiteContentId = (id: string) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new Error("Invalid website content ID");
  }
};

// Check Duplicate Slug
const checkDuplicateSlug = async (slug: string, excludeId?: string) => {
  const filter: any = { slug };

  if (excludeId) {
    filter._id = { $ne: excludeId };
  }

  const existingPage = await WebsiteContent.findOne(filter);

  if (existingPage) {
    throw new Error("Slug already exists");
  }
};

// Create Website Content
export const createWebsiteContent = async (data: any) => {
  await checkDuplicateSlug(data.slug);

  const page = await WebsiteContent.create(data);

  return page;
};

// Get All Website Pages
export const getAllWebsiteContents = async () => {
  return await WebsiteContent.find().sort({ createdAt: -1 });
};

// Get Website Page By ID
export const getWebsiteContentById = async (id: string) => {
  validateWebsiteContentId(id);

  const page = await WebsiteContent.findById(id);

  if (!page) {
    throw new Error("Website page not found");
  }

  return page;
};

// Update Website Content
export const updateWebsiteContent = async (
  id: string,
  data: any
) => {
  validateWebsiteContentId(id);

  if (data.slug) {
    await checkDuplicateSlug(data.slug, id);
  }

  const page = await WebsiteContent.findByIdAndUpdate(
    id,
    data,
    {
      new: true,
      runValidators: true,
    }
  );

  if (!page) {
    throw new Error("Website page not found");
  }

  return page;
};

// Update Website Page Status
export const updateWebsiteContentStatus = async (
  id: string,
  status: string
) => {
  validateWebsiteContentId(id);

  const page = await WebsiteContent.findByIdAndUpdate(
    id,
    { status },
    {
      new: true,
      runValidators: true,
    }
  );

  if (!page) {
    throw new Error("Website page not found");
  }

  return page;
};

// Delete Website Content
export const deleteWebsiteContent = async (id: string) => {
  validateWebsiteContentId(id);

  const page = await WebsiteContent.findByIdAndDelete(id);

  if (!page) {
    throw new Error("Website page not found");
  }

  return page;
};
