
import { v2 as cloudinary } from "cloudinary";
import { env } from "../config/env";

cloudinary.config({
  cloud_name: env.CLOUDINARY_CLOUD_NAME,
  api_key: env.CLOUDINARY_API_KEY,
  api_secret: env.CLOUDINARY_API_SECRET,
  secure: true,
});

export interface CloudinaryResumeUploadResult {
  public_id: string;
  resource_type: string;
  bytes: number;
  format?: string;
}

export const uploadResumeToCloudinary = async (
  fileBuffer: Buffer,
  originalFileName: string
): Promise<CloudinaryResumeUploadResult> => {
  return new Promise((resolve, reject) => {
    const safeFileName = originalFileName
  .replace(/[^a-zA-Z0-9.-]/g, "-");

    const uploadStream = cloudinary.uploader.upload_stream(
      {
        resource_type: "raw",
        folder: "adp-softech/resumes",
        public_id: `${Date.now()}-${safeFileName}`,
        type: "private",
      },
      (error, result) => {
     if (error) {
  console.error("Cloudinary Upload Error:", error);
  reject(error);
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

export const generateResumeDownloadUrl = (
  publicId: string,
  format: string = "pdf",
  expiresAt: number = Math.floor(Date.now() / 1000) + 300
): string => {
  return cloudinary.utils.private_download_url(publicId, format, {
    resource_type: "raw",
    type: "private",
    expires_at: expiresAt,
  });
};