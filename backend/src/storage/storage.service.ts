
import { randomUUID } from "node:crypto";
import path from "node:path";
import { v2 as cloudinary } from "cloudinary";
import { env } from "../config/env";

const hasCloudinaryConfiguration = Boolean(
  env.CLOUDINARY_CLOUD_NAME &&
    env.CLOUDINARY_API_KEY &&
    env.CLOUDINARY_API_SECRET
);

if (hasCloudinaryConfiguration) {
  cloudinary.config({
    cloud_name: env.CLOUDINARY_CLOUD_NAME,
    api_key: env.CLOUDINARY_API_KEY,
    api_secret: env.CLOUDINARY_API_SECRET,
    secure: true,
  });
}

const requireCloudinaryConfiguration = (): void => {
  if (!hasCloudinaryConfiguration) {
    throw Object.assign(
      new Error("Cloudinary is not configured for file storage"),
      { statusCode: 503 }
    );
  }
};

export interface CloudinaryResumeUploadResult {
  public_id: string;
  resource_type: string;
  bytes: number;
  format?: string;
}

export interface CloudinaryJobDescriptionUploadResult {
  public_id: string;
  bytes: number;
  format: "pdf" | "doc" | "docx";
}

export const uploadResumeToCloudinary = async (
  fileBuffer: Buffer,
  originalFileName: string
): Promise<CloudinaryResumeUploadResult> => {
  requireCloudinaryConfiguration();
  return new Promise((resolve, reject) => {
    const safeFileName = path
      .basename(originalFileName)
      .replace(/[^a-zA-Z0-9.-]/g, "-")
      .slice(0, 180);

    const uploadStream = cloudinary.uploader.upload_stream(
      {
        resource_type: "raw",
        folder: "adp-softech/resumes",
        public_id: `${randomUUID()}-${safeFileName}`,
        type: "private",
      },
      (error, result) => {
        if (error) {
          console.error("Cloudinary resume upload failed", {
            errorName: error instanceof Error ? error.name : "UnknownError",
          });
          reject(new Error("Cloudinary resume upload failed"));
          return;
        }

        if (!result) {
          reject(new Error("Cloudinary upload returned no result"));
          return;
        }

        resolve({
          public_id: result.public_id,
          resource_type: result.resource_type,
          bytes: result.bytes,
          format: result.format,
        });
      }
    );

    uploadStream.end(fileBuffer);
  });
};

export const uploadJobDescriptionToCloudinary = async (
  fileBuffer: Buffer,
  originalFileName: string,
  format: "pdf" | "doc" | "docx"
): Promise<CloudinaryJobDescriptionUploadResult> => {
  requireCloudinaryConfiguration();
  const safeFileName = path
    .basename(originalFileName)
    .replace(/[^a-zA-Z0-9.-]/g, "-")
    .slice(0, 180);

  return new Promise((resolve, reject) => {
    const uploadStream = cloudinary.uploader.upload_stream(
      {
        resource_type: "raw",
        folder: "adp-softech/job-descriptions",
        public_id: `${randomUUID()}-${safeFileName}`,
        type: "private",
      },
      (error, result) => {
        if (error) {
          reject(new Error("Cloudinary job description upload failed"));
          return;
        }

        if (!result) {
          reject(new Error("Cloudinary upload returned no result"));
          return;
        }

        resolve({
          public_id: result.public_id,
          bytes: result.bytes,
          format,
        });
      }
    );

    uploadStream.end(fileBuffer);
  });
};

export const generateJobDescriptionDownloadUrl = (
  publicId: string,
  format: "pdf" | "doc" | "docx",
  expiresAt: number = Math.floor(Date.now() / 1000) + 300
): string => {
  requireCloudinaryConfiguration();
  return cloudinary.utils.private_download_url(publicId, format, {
    resource_type: "raw",
    type: "private",
    expires_at: expiresAt,
  });
};

export const generateResumeDownloadUrl = (
  publicId: string,
  format: string = "pdf",
  expiresAt: number = Math.floor(Date.now() / 1000) + 300
): string => {
  requireCloudinaryConfiguration();
  return cloudinary.utils.private_download_url(publicId, format, {
    resource_type: "raw",
    type: "private",
    expires_at: expiresAt,
  });
};

export const deleteFromCloudinary = async (
  publicId: string,
  resourceType: string = "raw"
): Promise<void> => {
  if (!hasCloudinaryConfiguration) return;
  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: resourceType,
      type: "private",
    });
  } catch {
    // Ignore cleanup failures
  }
};
