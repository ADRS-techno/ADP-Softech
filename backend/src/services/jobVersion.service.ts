import type { ClientSession } from "mongoose";
import JobVersion, {
  createJobVersionSnapshot,
  type IJobVersion,
} from "../models/JobVersion";
import type { IJob } from "../models/Job";

export interface OriginalJDFileMetadata {
  storageKey: string;
  fileName: string;
  mimeType: string;
  fileSize: number;
  format: "pdf" | "doc" | "docx";
}

const attachSession = <T>(query: T, session?: ClientSession): T => {
  if (session && query && typeof query === "object" && "session" in query) {
    (query as T & { session: (value: ClientSession) => T }).session(session);
  }
  return query;
};

export const createJobVersion = async (
  job: IJob,
  createdBy?: string,
  originalFile?: OriginalJDFileMetadata,
  session?: ClientSession
): Promise<IJobVersion> => {
  let inheritedFile: IJobVersion | null = null;
  if (!originalFile && job.currentJDVersion > 1) {
    const previousVersionQuery = JobVersion.findOne({
      job: job._id,
      version: job.currentJDVersion - 1,
    }).select("+originalJDFile");
    inheritedFile = await attachSession(
      previousVersionQuery,
      session
    );
  }

  const file = originalFile
    ? {
        originalJDFile: originalFile.storageKey,
        originalJDFileName: originalFile.fileName,
        originalJDMimeType: originalFile.mimeType,
        originalJDFileSize: originalFile.fileSize,
        originalJDFormat: originalFile.format,
      }
    : inheritedFile
      ? {
          originalJDFile: inheritedFile.originalJDFile,
          originalJDFileName: inheritedFile.originalJDFileName,
          originalJDMimeType: inheritedFile.originalJDMimeType,
          originalJDFileSize: inheritedFile.originalJDFileSize,
          originalJDFormat: inheritedFile.originalJDFormat,
        }
      : {};

  const records = await JobVersion.create(
    [
      {
        job: job._id,
        version: job.currentJDVersion,
        snapshot: createJobVersionSnapshot(job),
        createdBy,
        ...file,
      },
    ],
    session ? { session } : undefined
  );
  return records[0];
};

export const ensureCurrentJobVersion = async (
  job: IJob,
  createdBy?: string,
  session?: ClientSession
): Promise<IJobVersion> => {
  const currentVersionQuery = JobVersion.findOne({
    job: job._id,
    version: job.currentJDVersion,
  }).select("+originalJDFile");
  const currentVersion = await attachSession(currentVersionQuery, session);

  if (currentVersion) return currentVersion;

  try {
    return await createJobVersion(job, createdBy, undefined, session);
  } catch (error: unknown) {
    const isDuplicate =
      typeof error === "object" &&
      error !== null &&
      "code" in error &&
      error.code === 11000;
    if (session || !isDuplicate) throw error;

    const existingVersion = await JobVersion.findOne({
      job: job._id,
      version: job.currentJDVersion,
    }).select("+originalJDFile");
    if (!existingVersion) throw error;
    return existingVersion;
  }
};
