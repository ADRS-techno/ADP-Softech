
import multer from "multer";
import { fileTypeFromBuffer } from "file-type";

const storage = multer.memoryStorage();

const MAX_RESUME_FILE_SIZE = 10 * 1024 * 1024; // 10 MB

const allowedMimeTypes = [
  "application/pdf",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
];

const fileFilter: multer.Options["fileFilter"] = (_req, file, callback) => {
  if (allowedMimeTypes.includes(file.mimetype)) {
    callback(null, true);
  } else {
    callback(new Error("Only PDF, DOC and DOCX files are allowed"));
  }
};

export const resumeUpload = multer({
  storage,
  fileFilter,
  limits: {
    fileSize: MAX_RESUME_FILE_SIZE,
    files: 1,
  },
}).single("resume");

export const validateResumeFileContent = async (buffer: Buffer) => {
  const detectedFile = await fileTypeFromBuffer(buffer);

  if (!detectedFile) {
    throw new Error("Unable to identify file format");
  }

  const allowedMimeTypes = [
    "application/pdf",
    "application/msword",
    "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  ];

  if (!allowedMimeTypes.includes(detectedFile.mime)) {
    throw new Error("Invalid resume file content");
  }

  return detectedFile;
};
