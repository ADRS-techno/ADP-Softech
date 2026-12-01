import mongoose from "mongoose";
import Resume from "../models/Resume";
import Candidate from "../models/Candidate";
import Application from "../models/Application";
import {
  getApplicationAccessFilter,
  getAccessibleJobIds,
  type ApplicationAccessContext,
} from "./applicationAccess.service";
import { generateResumeDownloadUrl } from "../storage/storage.service";
import { createResumeVersion } from "./resumeUpload.service";
const DOWNLOAD_FORMAT_BY_MIME_TYPE: Record<string, string> = {
  "application/pdf": "pdf",
  "application/msword": "doc",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document":
    "docx",
};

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

const getAccessibleResumeIds = async (
  candidateId: string,
  access: ApplicationAccessContext
): Promise<string[] | null> => {
  const accessibleJobIds = await getAccessibleJobIds(access);
  if (accessibleJobIds === null) return null;

  const applications = await Application.find({
    candidate: candidateId,
    job: { $in: accessibleJobIds },
  }).select("resume submissionHistory.resume");
  if (applications.length === 0) {
    throw new Error("Access denied to this candidate");
  }

  return [
    ...new Set(
      applications.flatMap((application) => [
        ...(application.resume ? [application.resume.toString()] : []),
        ...application.submissionHistory.flatMap((submission) =>
          submission.resume ? [submission.resume.toString()] : []
        ),
      ])
    ),
  ];
};

// Upload resume and save metadata
export const uploadCandidateResume = async (
  candidateId: string,
  file: Express.Multer.File,
  access: ApplicationAccessContext,
  detectedMimeType = file.mimetype,
  applicationId?: string
) => {
  await verifyCandidateAccess(candidateId, access);

  if (applicationId && !mongoose.Types.ObjectId.isValid(applicationId)) {
    throw new Error("Invalid application ID");
  }
  if (access.role === "recruiter" && !applicationId) {
    throw Object.assign(
      new Error("Application ID is required when a recruiter uploads a resume"),
      { statusCode: 400 }
    );
  }

  const application = applicationId
    ? await Application.findOne({
        _id: applicationId,
        candidate: candidateId,
        ...(await getApplicationAccessFilter(access)),
      })
    : null;
  if (applicationId && !application) {
    throw Object.assign(new Error("Application not found"), {
      statusCode: 404,
    });
  }

  const resume = await createResumeVersion(candidateId, file, detectedMimeType);
  if (application) {
    application.resume = resume._id;
    application.resumeVersion = resume.version;
    application.submissionHistory.push({
      resume: resume._id,
      resumeVersion: resume.version,
      submittedAt: new Date(),
    });
    await application.save();
  }
  return resume;
};

// Get all resumes
export const getCandidateResumes = async (
  candidateId: string,
  access: ApplicationAccessContext
) => {
  await verifyCandidateAccess(candidateId, access);

  const resumeIds = await getAccessibleResumeIds(candidateId, access);
  return Resume.find({
    candidate: candidateId,
    ...(resumeIds === null ? {} : { _id: { $in: resumeIds } }),
  })
    .sort({ version: -1 })
    .select("-storageKey");
};

// Get latest resume
export const getLatestResume = async (
  candidateId: string,
  access: ApplicationAccessContext
) => {
  await verifyCandidateAccess(candidateId, access);

  const resumeIds = await getAccessibleResumeIds(candidateId, access);
  return Resume.findOne({
    candidate: candidateId,
    ...(resumeIds === null ? {} : { _id: { $in: resumeIds } }),
  })
    .sort({ version: -1 })
    .select("-storageKey");
};

// Get resume version history
export const getResumeVersionHistory = async (
  candidateId: string,
  access: ApplicationAccessContext
) => {
  await verifyCandidateAccess(candidateId, access);

  const resumeIds = await getAccessibleResumeIds(candidateId, access);
  return Resume.find({
    candidate: candidateId,
    ...(resumeIds === null ? {} : { _id: { $in: resumeIds } }),
  })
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

  const accessibleResumeIds = await getAccessibleResumeIds(candidateId, access);
  if (
    accessibleResumeIds !== null &&
    !accessibleResumeIds.includes(resumeId)
  ) {
    throw new Error("Resume not found");
  }
  const resume = await Resume.findOne({
    _id: resumeId,
    candidate: candidateId,
  }).select("+storageKey");

  if (!resume) {
    throw new Error("Resume not found");
  }
  const format = DOWNLOAD_FORMAT_BY_MIME_TYPE[resume.mimeType];
  const extension = resume.originalFileName.split(".").pop()?.toLowerCase();
  if (!format || extension !== format) {
    throw Object.assign(new Error("Stored resume file metadata is invalid"), {
      statusCode: 422,
    });
  }

  const downloadUrl = generateResumeDownloadUrl(
    resume.storageKey,
    format,
    Math.floor(Date.now() / 1000) + 300
  );

  return {
    originalFileName: resume.originalFileName,
    version: resume.version,
    downloadUrl,
    expiresIn: 300,
  };
};