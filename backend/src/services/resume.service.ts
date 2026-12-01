import Resume from "../models/Resume";
import Candidate from "../models/Candidate";
import Application from "../models/Application";
import {
  getAccessibleJobIds,
  type ApplicationAccessContext,
} from "./applicationAccess.service";
import { uploadResumeToCloudinary } from "../storage/storage.service";
import { v2 as cloudinary } from "cloudinary";
import { generateResumeDownloadUrl } from "../storage/storage.service";
const verifyCandidateAccess = async (
  candidateId: string,
  access: ApplicationAccessContext
) => {
  const candidateExists = await Candidate.findById(candidateId);

  if (!candidateExists) {
    throw new Error("Candidate not found");
  }

  // Super admin can access every candidate
  if (access.role === "super_admin") {
    return;
  }

  // Get jobs assigned to the logged-in recruiter
  const accessibleJobIds = await getAccessibleJobIds(access);

  // Candidate must have applied to at least one accessible job
  const applicationExists = await Application.exists({
    candidate: candidateId,
    job: { $in: accessibleJobIds },
  });

  if (!applicationExists) {
    throw new Error("Access denied to this candidate");
  }
};

// Upload resume and save metadata
export const uploadCandidateResume = async (
  candidateId: string,
  file: Express.Multer.File,
  access: ApplicationAccessContext
) => {
  await verifyCandidateAccess(candidateId, access);

  // Find the latest resume version
  const latestResume = await Resume.findOne({ candidate: candidateId })
    .sort({ version: -1 })
    .select("version");

  const nextVersion = latestResume ? latestResume.version + 1 : 1;

  // Upload file to Cloudinary
  const uploadedFile = await uploadResumeToCloudinary(
    file.buffer,
    file.originalname
  );

  try {
    // Save resume metadata to MongoDB
    const resume = await Resume.create({
      candidate: candidateId,
      originalFileName: file.originalname,
      mimeType: file.mimetype,
      fileSize: file.size,
      storageKey: uploadedFile.public_id,
      version: nextVersion,
      uploadedAt: new Date(),
    });

    return resume;
  } catch (error) {
    // Delete Cloudinary file if database save fails
    try {
      await cloudinary.uploader.destroy(uploadedFile.public_id, {
        resource_type: "raw",
        type: "private",
      });
    } catch (cleanupError) {
      console.error("Cloudinary cleanup failed:", cleanupError);
    }

    throw error;
  }
};

// Get all resumes
export const getCandidateResumes = async (
  candidateId: string,
  access: ApplicationAccessContext
) => {
  await verifyCandidateAccess(candidateId, access);

  return Resume.find({ candidate: candidateId })
    .sort({ version: -1 })
    .select("-storageKey");
};

// Get latest resume
export const getLatestResume = async (
  candidateId: string,
  access: ApplicationAccessContext
) => {
  await verifyCandidateAccess(candidateId, access);

  return Resume.findOne({ candidate: candidateId })
    .sort({ version: -1 })
    .select("-storageKey");
};

// Get resume version history
export const getResumeVersionHistory = async (
  candidateId: string,
  access: ApplicationAccessContext
) => {
  await verifyCandidateAccess(candidateId, access);

  return Resume.find({ candidate: candidateId })
    .sort({ version: -1 })
    .select("-storageKey");
};
// Generate secure resume download URL
export const getResumeDownloadUrl = async (
  candidateId: string,
  resumeId: string,
  access: ApplicationAccessContext
) => {
  await verifyCandidateAccess(candidateId, access);

  const resume = await Resume.findOne({
    _id: resumeId,
    candidate: candidateId,
  });

  if (!resume) {
    throw new Error("Resume not found");
  }

  const downloadUrl = generateResumeDownloadUrl(
    resume.storageKey,
    "pdf",
    Math.floor(Date.now() / 1000) + 300
  );

  return {
    originalFileName: resume.originalFileName,
    version: resume.version,
    downloadUrl,
    expiresIn: 300,
  };
};