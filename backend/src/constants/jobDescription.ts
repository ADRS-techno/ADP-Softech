export const JOB_DESCRIPTION_SOURCES = [
  "manual",
  "paste",
  "upload",
  "excel",
  "csv",
  "google_sheets",
  "api",
] as const;

export type JobDescriptionSource =
  (typeof JOB_DESCRIPTION_SOURCES)[number];

export const JOB_DESCRIPTION_PARSING_STATUSES = [
  "pending",
  "processing",
  "completed",
  "failed",
] as const;

export type JobDescriptionParsingStatus =
  (typeof JOB_DESCRIPTION_PARSING_STATUSES)[number];

export const JOB_DESCRIPTION_FILE_FORMATS = [
  "pdf",
  "doc",
  "docx",
  "txt",
  "csv",
  "xlsx",
] as const;

export type JobDescriptionFileFormat =
  (typeof JOB_DESCRIPTION_FILE_FORMATS)[number];
