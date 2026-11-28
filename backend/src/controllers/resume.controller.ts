
import type { Response, NextFunction } from "express";
import type { AuthRequest } from "../middleware/auth.middleware";
import { validateResumeFileContent } from "../middleware/resumeUpload.middleware";
import {
  getCandidateResumes,
  getLatestResume,
  getResumeVersionHistory,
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

    const detectedFile = await validateResumeFileContent(file.buffer);

    res.status(200).json({
      success: true,
      message: "Resume file validated successfully",
      file: {
        originalFileName: file.originalname,
        mimeType: detectedFile.mime,
        fileSize: file.size,
      },
    });
  } catch (error) {
    next(error);
  }
};