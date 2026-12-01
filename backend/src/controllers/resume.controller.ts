import type { Response, NextFunction } from "express";
import type { AuthRequest } from "../middleware/auth.middleware";
import { validateResumeFileContent } from "../middleware/resumeUpload.middleware";
import { logAuditEvent } from "../middleware/auditLog.middleware";
import {
  getCandidateResumes,
  getLatestResume,
  getResumeVersionHistory,
  getResumeDownloadUrl,
  uploadCandidateResume,
} from "../services/resume.service";

export const getCandidateResumesController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const candidateId = String(req.params.candidateId);
    const access = req.user!;

    const resumes = await getCandidateResumes(candidateId, access);

    res.status(200).json({
      success: true,
      message: "Resumes fetched successfully",
      total: resumes.length,
      resumes,
    });
  } catch (error) {
    next(error);
  }
};

export const getLatestResumeController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const candidateId = String(req.params.candidateId);
    const access = req.user!;

    const resume = await getLatestResume(candidateId, access);

    res.status(200).json({
      success: true,
      message: "Latest resume fetched successfully",
      resume,
    });
  } catch (error) {
    next(error);
  }
};

export const getResumeVersionHistoryController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const candidateId = String(req.params.candidateId);
    const access = req.user!;

    const versions = await getResumeVersionHistory(candidateId, access);

    res.status(200).json({
      success: true,
      message: "Resume version history fetched successfully",
      total: versions.length,
      versions,
    });
  } catch (error) {
    next(error);
  }
};

export const uploadResumeController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const file = req.file;

    if (!file) {
      res.status(400).json({
        success: false,
        message: "Resume file is required",
      });
      return;
    }

    const candidateId = String(req.params.candidateId);
    const access = req.user!;
    const applicationId =
      typeof req.body?.applicationId === "string"
        ? req.body.applicationId.trim()
        : undefined;

    const detectedFile = await validateResumeFileContent(
      file.buffer,
      file.originalname,
      file.mimetype
    );

    const resume = await uploadCandidateResume(
      candidateId,
      file,
      access,
      detectedFile.mime,
      applicationId
    );

    await logAuditEvent(req, {
      action: "UPLOAD",
      module: "RESUME",
      description: "Resume version uploaded",
      entityId: resume._id.toString(),
      metadata: {
        candidateId,
        applicationId,
        version: resume.version,
      },
    });

    res.status(201).json({
      success: true,
      message: "Resume uploaded successfully",
      resume: {
        id: resume._id,
        candidate: resume.candidate,
        originalFileName: resume.originalFileName,
        mimeType: detectedFile.mime,
        fileSize: resume.fileSize,
        version: resume.version,
        uploadedAt: resume.uploadedAt,
      },
    });
  } catch (error) {
    next(error);
  }
};
export const downloadResumeController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
) => {
  try {
    const candidateId = String(req.params.candidateId);
    const resumeId = String(req.params.resumeId);
    const access = req.user!;

    const result = await getResumeDownloadUrl(
      candidateId,
      resumeId,
      access
    );

    await logAuditEvent(req, {
      action: "DOWNLOAD",
      module: "RESUME",
      description: "Private resume download URL generated",
      entityId: resumeId,
      metadata: { candidateId, version: result.version },
    });

    res.status(200).json({
      success: true,
      message: "Resume download URL generated successfully",
      resume: result,
    });
  } catch (error) {
    next(error);
  }
};