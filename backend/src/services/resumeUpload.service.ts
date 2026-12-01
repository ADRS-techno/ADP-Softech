import { createHash } from "node:crypto";
import path from "node:path";
import mongoose from "mongoose";
import Candidate from "../models/Candidate";
import Resume, { type IResume } from "../models/Resume";
import { uploadResumeToCloudinary } from "../storage/storage.service";
import { v2 as cloudinary } from "cloudinary";
import { nextSequence } from "./sequence.service";

const MAX_RESUME_BYTES = 10 * 1024 * 1024;

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

const cleanupUploadedFile = async (publicId: string): Promise<void> => {
  try {
    await cloudinary.uploader.destroy(publicId, {
      resource_type: "raw",
      type: "private",
    });
  } catch {
    console.error("Cloudinary resume cleanup failed.");
  }
};

const flagPossibleDuplicateCandidates = async (
  candidateId: string,
  possibleDuplicateIds: mongoose.Types.ObjectId[]
): Promise<void> => {
  const candidateObjectId = new mongoose.Types.ObjectId(candidateId);
  await Promise.all([
    Candidate.updateOne(
      { _id: candidateId },
      {
        $addToSet: {
          possibleDuplicateCandidates: { $each: possibleDuplicateIds },
        },
      }
    ),
    Candidate.updateMany(
      { _id: { $in: possibleDuplicateIds } },
      { $addToSet: { possibleDuplicateCandidates: candidateObjectId } }
    ),
  ]);
};

export const createResumeVersion = async (
  candidateId: string,
  file: Express.Multer.File,
  mimeType: string
): Promise<IResume> => {
  if (!mongoose.Types.ObjectId.isValid(candidateId)) {
    throw new Error("Invalid candidate ID");
  }
  if (
    !file.buffer.length ||
    file.size <= 0 ||
    file.size !== file.buffer.length ||
    file.size > MAX_RESUME_BYTES
  ) {
    throw Object.assign(new Error("Resume file must be between 1 byte and 10 MB"), {
      statusCode: file.size > MAX_RESUME_BYTES ? 413 : 400,
    });
  }

  const checksum = createHash("sha256").update(file.buffer).digest("hex");
  const sameCandidateResume = await Resume.findOne({
    candidate: candidateId,
    checksum,
  }).select("+storageKey");
  if (sameCandidateResume) return sameCandidateResume;

  const priorMatchingCandidateIds = (await Resume.distinct("candidate", {
    candidate: { $ne: candidateId },
    checksum,
  })) as mongoose.Types.ObjectId[];
  const latestResume = await Resume.findOne({ candidate: candidateId })
    .sort({ version: -1 })
    .select("version");
  const version = await nextSequence(
    `resume-version:${candidateId}`,
    latestResume?.version ?? 0
  );
  const fileName =
    path
      .basename(file.originalname)
      .replace(/[\u0000-\u001f\u007f]/g, "")
      .trim()
      .slice(0, 255) || "resume";
  const uploadedFile = await uploadResumeToCloudinary(file.buffer, fileName);
  if (
    uploadedFile.resource_type !== "raw" ||
    uploadedFile.bytes !== file.size ||
    !/^adp-softech\/resumes\/[A-Za-z0-9._-]+$/.test(uploadedFile.public_id)
  ) {
    await cleanupUploadedFile(uploadedFile.public_id);
    throw Object.assign(new Error("Resume storage returned invalid metadata"), {
      statusCode: 502,
    });
  }

  let resume: IResume;
  try {
    resume = await Resume.create({
      candidate: candidateId,
      originalFileName: fileName,
      mimeType,
      fileSize: file.size,
      storageKey: uploadedFile.public_id,
      checksum,
      version,
      uploadedAt: new Date(),
    });
  } catch (error: unknown) {
    await cleanupUploadedFile(uploadedFile.public_id);
    if (!isDuplicateKeyError(error)) throw error;

    const duplicate = await Resume.findOne({
      candidate: candidateId,
      checksum,
    }).select("+storageKey");
    if (duplicate) return duplicate;
    throw error;
  }

  if (priorMatchingCandidateIds.length === 0) return resume;

  try {
    await flagPossibleDuplicateCandidates(
      candidateId,
      priorMatchingCandidateIds
    );
    return resume;
  } catch (error: unknown) {
    await Resume.deleteOne({ _id: resume._id });
    await cleanupUploadedFile(uploadedFile.public_id);
    throw error;
  }
};
