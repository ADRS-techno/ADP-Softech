
import Resume from "../models/Resume";
import Candidate from "../models/Candidate";
import Application from "../models/Application";
import {
  getAccessibleJobIds,
  type ApplicationAccessContext,
} from "./applicationAccess.service";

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

  // Candidate must have applied to at least one of those jobs
  const applicationExists = await Application.exists({
    candidate: candidateId,
    job: { $in: accessibleJobIds },
  });

  if (!applicationExists) {
    throw new Error("Access denied to this candidate");
  }
};

export const getCandidateResumes = async (
  candidateId: string,
  access: ApplicationAccessContext
) => {
  await verifyCandidateAccess(candidateId, access);

  return Resume.find({ candidate: candidateId })
    .sort({ version: -1 })
    .select("-storageKey");
};

export const getLatestResume = async (
  candidateId: string,
  access: ApplicationAccessContext
) => {
  await verifyCandidateAccess(candidateId, access);

  return Resume.findOne({ candidate: candidateId })
    .sort({ version: -1 })
    .select("-storageKey");
};

export const getResumeVersionHistory = async (
  candidateId: string,
  access: ApplicationAccessContext
) => {
  await verifyCandidateAccess(candidateId, access);

  return Resume.find({ candidate: candidateId })
    .sort({ version: -1 })
    .select("-storageKey");
};
