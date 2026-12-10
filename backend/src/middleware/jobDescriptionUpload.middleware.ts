import multer from "multer";
import { fileTypeFromBuffer } from "file-type";
import type { NextFunction, Request, Response } from "express";

const MAX_JOB_DESCRIPTION_FILE_SIZE = 10 * 1024 * 1024;
const allowedMimeTypes = new Set([
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
]);
const mimeTypeByExtension: Record<string, string> = {
  pdf: "application/pdf",
  doc: "application/msword",
  docx: "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
};

const requestError = (message: string, statusCode = 400) =>
  Object.assign(new Error(message), { statusCode });

const getExtension = (fileName: string): string | undefined =>
  fileName
    .split(/[\\/]/)
    .pop()
    ?.split(".")
    .pop()
    ?.toLowerCase();

const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: (_req, file, callback) => {
    const extension = getExtension(file.originalname);
    if (
      !extension ||
      !mimeTypeByExtension[extension] ||
      mimeTypeByExtension[extension] !== file.mimetype ||
      !allowedMimeTypes.has(file.mimetype)
    ) {
      callback(requestError("Only valid PDF, DOC and DOCX files are allowed"));
      return;
    }

    callback(null, true);
  },
  limits: {
    fileSize: MAX_JOB_DESCRIPTION_FILE_SIZE,
    files: 1,
  },
});

export const jobDescriptionUpload = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  upload.single("file")(req, res, (error: unknown) => {
    if (!error) {
      next();
      return;
    }

    if (error instanceof multer.MulterError) {
      next(
        requestError(
          error.code === "LIMIT_FILE_SIZE"
            ? "Job description file must be 10 MB or smaller"
            : "Invalid job description upload",
          error.code === "LIMIT_FILE_SIZE" ? 413 : 400
        )
      );
      return;
    }

    next(error);
  });
};

export const validateJobDescriptionFileContent = async (
  req: Request,
  _res: Response,
  next: NextFunction
): Promise<void> => {
  const file = req.file;
  if (!file) {
    next(requestError("Job description file is required"));
    return;
  }

  try {
    const extension = getExtension(file.originalname);
    if (!extension || !mimeTypeByExtension[extension]) {
      throw requestError("Only PDF, DOC and DOCX files are allowed");
    }
    if (
      file.size <= 0 ||
      file.size !== file.buffer.length ||
      file.size > MAX_JOB_DESCRIPTION_FILE_SIZE
    ) {
      throw requestError("Job description file must be between 1 byte and 10 MB");
    }

    const detectedFile = await fileTypeFromBuffer(file.buffer);
    const isLegacyWordDocument =
      extension === "doc" &&
      detectedFile?.mime === "application/x-cfb" &&
      file.buffer.indexOf(Buffer.from("WordDocument", "utf16le")) >= 0;
    const isModernDocument =
      extension !== "doc" &&
      detectedFile?.mime === mimeTypeByExtension[extension];

    if (!isLegacyWordDocument && !isModernDocument) {
      throw requestError(
        "Job description file extension or MIME type does not match its content"
      );
    }

    next();
  } catch (error: unknown) {
    next(error);
  }
};

/**
 * The parse endpoint accepts either pasted text or a single uploaded file.
 * Multer only runs for multipart requests so JSON/text requests are untouched.
 */
export const jobDescriptionParseUpload = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!req.is("multipart/form-data")) {
    next();
    return;
  }

  jobDescriptionUpload(req, res, next);
};

/**
 * Optional counterpart to validateJobDescriptionFileContent: when the request
 * contains text only there is no file to validate.
 */
export const validateOptionalJobDescriptionFileContent = (
  req: Request,
  res: Response,
  next: NextFunction
): void => {
  if (!req.file) {
    next();
    return;
  }

  void validateJobDescriptionFileContent(req, res, next);
};
