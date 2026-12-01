
import multer from "multer";
import { fileTypeFromBuffer } from "file-type";
import type { NextFunction, Request, Response } from "express";
import path from "node:path";

const storage = multer.memoryStorage();

const MAX_RESUME_FILE_SIZE = 10 * 1024 * 1024;

const mimeTypeByExtension: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

const requestError = (message: string, statusCode = 400) =>
  Object.assign(new Error(message), { statusCode });

const getExtension = (fileName: string): string | undefined =>
  path.extname(path.basename(fileName)).slice(1).toLowerCase() || undefined;

const fileFilter: multer.Options["fileFilter"] = (_req, file, callback) => {
  const extension = getExtension(file.originalname);
  if (!extension || mimeTypeByExtension[extension] !== file.mimetype) {
    callback(requestError("Only valid PDF, DOC and DOCX files are allowed"));
    return;
  }

  callback(null, true);
};

const upload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_RESUME_FILE_SIZE,
    files: 1,
  },
});

export const resumeUpload = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  upload.single("resume")(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError) {
      next(
        requestError(
          error.code === "LIMIT_FILE_SIZE"
            ? "Resume file must be 10 MB or smaller"
            : "Invalid resume upload",
          error.code === "LIMIT_FILE_SIZE" ? 413 : 400
        )
      );
      return;
    }

    next(error);
  });
};

export const validateResumeFileContent = async (
  buffer: Buffer,
  originalFileName: string,
  declaredMimeType?: string
) => {
  const detectedFile = await fileTypeFromBuffer(buffer);

  if (!detectedFile) {
    throw requestError("Unable to identify file format");
  }

  const extensionByMimeType: Record<string, string> = {
    "application/pdf": "pdf",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
      "docx",
  };
  const suppliedExtension = getExtension(originalFileName);
  const isLegacyWordDocument =
    suppliedExtension === "doc" &&
    detectedFile.mime === "application/x-cfb" &&
    buffer.indexOf(Buffer.from("WordDocument", "utf16le")) >= 0;
  const isStandardDocument =
    suppliedExtension !== "doc" &&
    extensionByMimeType[detectedFile.mime] === suppliedExtension;
  const expectedMimeType = suppliedExtension
    ? mimeTypeByExtension[suppliedExtension]
    : undefined;

  if (
    (!isLegacyWordDocument && !isStandardDocument) ||
    (declaredMimeType !== undefined &&
      declaredMimeType !== expectedMimeType)
  ) {
    throw requestError(
      "Resume file extension or MIME type does not match its content"
    );
  }

  return isLegacyWordDocument
    ? { ...detectedFile, mime: "application/msword", ext: "doc" }
    : detectedFile;
};
