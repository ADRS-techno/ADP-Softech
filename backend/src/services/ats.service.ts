import { createHash, randomUUID } from "node:crypto";
import path from "node:path";
import mongoose, { type FilterQuery, type Types } from "mongoose";
import { fileTypeFromBuffer } from "file-type";
import Application, { type IApplication } from "../models/Application";
import ATSAnalysis, {
  type IATSAnalysis,
  type ATSProcessingStatus,
} from "../models/ATSAnalysis";
import Candidate, { type ICandidate } from "../models/Candidate";
import Job, { type IJob } from "../models/Job";
import JobVersion, { type IJobVersion } from "../models/JobVersion";
import Resume, { type IResume } from "../models/Resume";
import type { ATSScoreBandKey } from "../ats/config";
import {
  DEFAULT_ATS_CONFIGURATION,
  type ATSConfiguration,
} from "../ats/config";
import {
  createJobSnapshot,
  parseJobRequirements,
  type JobSnapshot,
} from "../ats/jobParser";
import { matchResumeToJob } from "../ats/matching";
import {
  extractResumeText,
  parseResumeText,
  ResumeExtractionError,
} from "../ats/resumeParser";
import { scoreATSMatch } from "../ats/scoring";
import {
  generateJobDescriptionDownloadUrl,
  generateResumeDownloadUrl,
} from "../storage/storage.service";
import { createAuditLog } from "./auditLog.service";
import {
  getApplicationAccessFilter,
  getAccessibleJobIds,
  type ApplicationAccessContext,
} from "./applicationAccess.service";
import { getSystemSettings, updateSystemSettings } from "./systemSetting.service";
import { ensureCurrentJobVersion } from "./jobVersion.service";

const MAX_RESUME_BYTES = 10 * 1024 * 1024;
const MAX_JOB_DESCRIPTION_BYTES = 10 * 1024 * 1024;
const ACTIVE_ANALYSIS_TIMEOUT_MS = 5 * 60 * 1000;
const isCloudinaryUrl = (url: URL): boolean =>
  url.protocol === "https:" &&
  (url.hostname === "api.cloudinary.com" ||
    url.hostname === "res.cloudinary.com" ||
    url.hostname.endsWith(".res.cloudinary.com"));
const ATS_ANALYSIS_VERSION = 1;

const createError = (message: string, statusCode: number) =>
  Object.assign(new Error(message), { statusCode });

const hasMongoErrorCode = (error: unknown, code: number): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === code;

export const getATSConfiguration = async (): Promise<ATSConfiguration> => {
  const settings = await getSystemSettings();
  const configuration = settings.atsConfiguration;

  if (!configuration) return DEFAULT_ATS_CONFIGURATION;

  return {
    weights: {
      ...DEFAULT_ATS_CONFIGURATION.weights,
      ...configuration.weights,
    },
    scoreBands: {
      ...DEFAULT_ATS_CONFIGURATION.scoreBands,
      ...configuration.scoreBands,
    },
  };
};

export const updateATSConfiguration = async (
  configuration: ATSConfiguration
): Promise<ATSConfiguration> => {
  const settings = await updateSystemSettings({
    atsConfiguration: configuration,
  });
  return settings.atsConfiguration;
};

interface AnalysisInputs {
  application: IApplication;
  candidate: ICandidate;
  job: IJob;
  jdVersion: IJobVersion;
  resume: IResume;
  jobSnapshot: JobSnapshot;
  jobVersion: string;
  analysisFingerprint: string;
}

const getApplicationForAccess = async (
  applicationId: string,
  access: ApplicationAccessContext
): Promise<IApplication> => {
  if (!mongoose.Types.ObjectId.isValid(applicationId)) {
    throw createError("Invalid application ID", 400);
  }

  const accessFilter = await getApplicationAccessFilter(access);
  const application = await Application.findOne({
    _id: applicationId,
    ...accessFilter,
  });

  if (!application) throw createError("Application not found", 404);
  return application;
};

const resolveAnalysisInputs = async (
  applicationId: string,
  access: ApplicationAccessContext,
  configuration: ATSConfiguration
): Promise<AnalysisInputs> => {
  const application = await getApplicationForAccess(applicationId, access);
  const [candidate, job] = await Promise.all([
    Candidate.findById(application.candidate),
    Job.findById(application.job),
  ]);
  const resume = application.resume
    ? await Resume.findById(application.resume).select("+storageKey")
    : await Resume.findOne({ candidate: application.candidate })
        .sort({ version: -1 })
        .select("+storageKey");

  if (!candidate) throw createError("Application candidate was not found", 404);
  if (!job) throw createError("Application job was not found", 404);
  if (application.candidate.toString() !== candidate._id.toString()) {
    throw createError("Application candidate relationship is invalid", 409);
  }
  if (application.job.toString() !== job._id.toString()) {
    throw createError("Application job relationship is invalid", 409);
  }
  if (!resume) {
    throw createError("Candidate has no resume to analyze", 422);
  }
  if (resume.candidate.toString() !== candidate._id.toString()) {
    throw createError("Resume candidate relationship is invalid", 409);
  }
  if (
    application.resumeVersion !== undefined &&
    application.resumeVersion !== resume.version
  ) {
    throw createError("Application resume version reference is invalid", 409);
  }
  if (!application.resume) {
    application.resume = resume._id;
    application.resumeVersion = resume.version;
    await application.save();
  }

  let jdVersion: IJobVersion | null = application.jdVersion
    ? await JobVersion.findOne({
        _id: application.jdVersion,
        job: job._id,
      })
    : null;

  if (application.jdVersion && !jdVersion) {
    throw createError("Application JD version was not found", 409);
  }

  if (!jdVersion) {
    jdVersion = await ensureCurrentJobVersion(job, access.userId);
    application.jdVersion = jdVersion._id;
    application.jdVersionNumber = jdVersion.version;
    await application.save();
  }

  if (
    application.jdVersionNumber !== undefined &&
    application.jdVersionNumber !== jdVersion.version
  ) {
    throw createError("Application JD version reference is invalid", 409);
  }

  const jobVersion = `${jdVersion._id.toString()}:v${jdVersion.version}`;
  const jobSnapshot = createJobSnapshot(jdVersion.snapshot, jobVersion);
  const analysisFingerprint = createHash("sha256")
    .update(
      JSON.stringify({
        application: application._id.toString(),
        candidate: candidate._id.toString(),
        candidateUpdatedAt: candidate.updatedAt?.toISOString(),
        candidateExperience: candidate.totalExperience,
        candidateRelevantExperience: candidate.relevantExperience,
        resume: resume._id.toString(),
        resumeVersion: resume.version,
        resumeStorageKey: resume.storageKey,
        job: job._id.toString(),
        jobSnapshot,
        configuration,
        analysisVersion: ATS_ANALYSIS_VERSION,
      })
    )
    .digest("hex");

  return {
    application,
    candidate,
    job,
    jdVersion,
    resume,
    jobSnapshot,
    jobVersion,
    analysisFingerprint,
  };
};

const latestForFingerprint = (
  applicationId: string,
  analysisFingerprint: string
) =>
  ATSAnalysis.findOne({ application: applicationId, analysisFingerprint })
    .sort({ runNumber: -1 })
    .exec();

export interface ATSAnalysisRequest {
  analysis: IATSAnalysis;
  created: boolean;
}

const scheduleAnalysis = (analysisId: string): void => {
  setImmediate(() => {
    void processATSAnalysis(analysisId).catch((error: unknown) => {
      console.error("ATS worker failed to finalize an analysis.");
      console.error(error instanceof Error ? error.message : "Unknown error");
    });
  });
};

let atsRecoveryTimer: NodeJS.Timeout | undefined;
let atsRecoveryRunning = false;

export const startATSRecoveryWorker = (): void => {
  if (atsRecoveryTimer) return;

  const recover = async (): Promise<void> => {
    if (atsRecoveryRunning) return;
    atsRecoveryRunning = true;
    try {
      const staleCutoff = new Date(Date.now() - ACTIVE_ANALYSIS_TIMEOUT_MS);
      const pendingAnalyses = await ATSAnalysis.find({
        $or: [
          { processingStatus: "pending" },
          {
            processingStatus: "processing",
            updatedAt: { $lt: staleCutoff },
          },
        ],
      })
        .sort({ createdAt: 1 })
        .limit(25)
        .select("_id")
        .lean();

      for (const analysis of pendingAnalyses) {
        scheduleAnalysis(analysis._id.toString());
      }
    } finally {
      atsRecoveryRunning = false;
    }
  };

  void recover().catch((error: unknown) => {
    console.error("ATS recovery scan failed.");
    console.error(error instanceof Error ? error.message : "Unknown error");
  });
  atsRecoveryTimer = setInterval(() => {
    void recover().catch((error: unknown) => {
      console.error("ATS recovery scan failed.");
      console.error(error instanceof Error ? error.message : "Unknown error");
    });
  }, 30_000);
  atsRecoveryTimer.unref();
};

export const requestATSAnalysis = async (
  applicationId: string,
  access: ApplicationAccessContext,
  options: { force?: boolean } = {}
): Promise<ATSAnalysisRequest> => {
  const configuration = await getATSConfiguration();
  const inputs = await resolveAnalysisInputs(
    applicationId,
    access,
    configuration
  );
  const current = await latestForFingerprint(
    applicationId,
    inputs.analysisFingerprint
  );

  const isFreshlyActive =
    current &&
    (current.processingStatus === "pending" ||
      current.processingStatus === "processing") &&
    Date.now() - current.updatedAt.getTime() < ACTIVE_ANALYSIS_TIMEOUT_MS;

  if (
    current &&
    (isFreshlyActive ||
      (current.processingStatus === "completed" && !options.force))
  ) {
    return { analysis: current, created: false };
  }

  const runNumber = current ? current.runNumber + 1 : 1;
  let analysis: IATSAnalysis;
  try {
    analysis = await ATSAnalysis.create({
      candidate: inputs.candidate._id,
      initiatedBy: access.userId,
      application: inputs.application._id,
      job: inputs.job._id,
      jdVersion: inputs.jdVersion._id,
      resume: inputs.resume._id,
      resumeVersion: inputs.resume.version,
      jobVersion: inputs.jobVersion,
      jobSnapshot: inputs.jobSnapshot,
      analysisFingerprint: inputs.analysisFingerprint,
      runNumber,
      analysisVersion: ATS_ANALYSIS_VERSION,
      analysisConfiguration: configuration,
      candidateExperience: inputs.candidate.totalExperience,
      candidateRelevantExperience: inputs.candidate.relevantExperience,
      categoryWeights: configuration.weights,
      processingStatus: "pending",
    });
  } catch (error: unknown) {
    if (!hasMongoErrorCode(error, 11000)) throw error;
    const alreadyCreated = await latestForFingerprint(
      applicationId,
      inputs.analysisFingerprint
    );
    if (alreadyCreated) return { analysis: alreadyCreated, created: false };
    throw error;
  }

  scheduleAnalysis(analysis._id.toString());
  return { analysis, created: true };
};

const getPrivateResumeBuffer = async (
  storageKey: string,
  originalFileName: string,
  mimeType: string,
  fileSize: number
): Promise<Buffer> => {
  if (
    !/^adp-softech\/resumes\/[A-Za-z0-9._-]+$/.test(storageKey) ||
    !Number.isInteger(fileSize) ||
    fileSize <= 0 ||
    fileSize > MAX_RESUME_BYTES
  ) {
    throw new ResumeExtractionError(
      "The stored resume metadata is invalid or exceeds the supported file size."
    );
  }

  const extension = originalFileName.split(".").pop()?.toLowerCase();
  if (
    (mimeType === "application/pdf" && extension !== "pdf") ||
    (mimeType ===
      "application/vnd.openxmlformats-officedocument.wordprocessingml.document" &&
      extension !== "docx")
  ) {
    throw new ResumeExtractionError(
      "Resume file type metadata does not match a supported PDF or DOCX file."
    );
  }

  const url = generateResumeDownloadUrl(
    storageKey,
    extension,
    Math.floor(Date.now() / 1000) + 300
  );
  let downloadUrl = new URL(url);
  if (!isCloudinaryUrl(downloadUrl)) {
    throw new ResumeExtractionError(
      "The private resume download URL could not be validated."
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    let response: Response | undefined;
    for (let redirectCount = 0; redirectCount <= 3; redirectCount += 1) {
      response = await fetch(downloadUrl, {
        signal: controller.signal,
        redirect: "manual",
      });
      if (response.status < 300 || response.status >= 400) break;

      const location = response.headers.get("location");
      if (!location || redirectCount === 3) {
        throw new ResumeExtractionError(
          "Cloudinary returned an invalid private resume redirect."
        );
      }
      downloadUrl = new URL(location, downloadUrl);
      if (!isCloudinaryUrl(downloadUrl)) {
        throw new ResumeExtractionError(
          "Cloudinary returned an untrusted resume redirect."
        );
      }
    }

    if (!response) {
      throw new ResumeExtractionError(
        "The private resume could not be retrieved from Cloudinary."
      );
    }
    if (!response.ok || !response.body) {
      throw new ResumeExtractionError(
        "The private resume could not be retrieved from Cloudinary."
      );
    }

    const contentLength = Number(response.headers.get("content-length"));
    if (Number.isFinite(contentLength) && contentLength > MAX_RESUME_BYTES) {
      throw new ResumeExtractionError(
        "The resume exceeds the 10 MB analysis limit."
      );
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_RESUME_BYTES) {
        await reader.cancel();
        throw new ResumeExtractionError(
          "The resume exceeds the 10 MB analysis limit."
        );
      }
      chunks.push(value);
    }

    if (totalBytes === 0) {
      throw new ResumeExtractionError("The stored resume file is empty.");
    }
    return Buffer.concat(chunks.map((chunk) => Buffer.from(chunk)));
  } catch (error: unknown) {
    if (error instanceof ResumeExtractionError) throw error;
    if (controller.signal.aborted) {
      throw new ResumeExtractionError(
        "Cloudinary did not retrieve the private resume before the timeout."
      );
    }
    throw new ResumeExtractionError(
      "The private resume could not be retrieved from Cloudinary."
    );
  } finally {
    clearTimeout(timeout);
  }
};

const getPrivateJobDescriptionText = async (
  storageKey: string,
  fileName: string,
  format: "pdf" | "doc" | "docx",
  fileSize: number
): Promise<string> => {
  if (
    !/^adp-softech\/job-descriptions\/[A-Za-z0-9._-]+$/.test(storageKey) ||
    !Number.isInteger(fileSize) ||
    fileSize <= 0 ||
    fileSize > MAX_JOB_DESCRIPTION_BYTES
  ) {
    throw new ResumeExtractionError(
      "The stored job description metadata is invalid or exceeds the supported file size."
    );
  }
  if (format === "doc") {
    throw new ResumeExtractionError(
      "Legacy DOC job descriptions cannot be parsed automatically and require manual review."
    );
  }
  const expectedMime =
    format === "pdf"
      ? "application/pdf"
      : "application/vnd.openxmlformats-officedocument.wordprocessingml.document";
  if (path.extname(fileName).slice(1).toLowerCase() !== format) {
    throw new ResumeExtractionError(
      "Job description file metadata does not match its stored format."
    );
  }

  let url = new URL(
    generateJobDescriptionDownloadUrl(
      storageKey,
      format,
      Math.floor(Date.now() / 1000) + 300
    )
  );
  if (!isCloudinaryUrl(url)) {
    throw new ResumeExtractionError(
      "The private job description download URL could not be validated."
    );
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 20_000);
  try {
    let response: Response | undefined;
    for (let redirectCount = 0; redirectCount <= 3; redirectCount += 1) {
      response = await fetch(url, {
        signal: controller.signal,
        redirect: "manual",
      });
      if (response.status < 300 || response.status >= 400) break;
      const location = response.headers.get("location");
      if (!location || redirectCount === 3) {
        throw new ResumeExtractionError(
          "Cloudinary returned an invalid private job description redirect."
        );
      }
      url = new URL(location, url);
      if (!isCloudinaryUrl(url)) {
        throw new ResumeExtractionError(
          "Cloudinary returned an untrusted job description redirect."
        );
      }
    }

    if (!response?.ok || !response.body) {
      throw new ResumeExtractionError(
        "The private job description could not be retrieved from Cloudinary."
      );
    }
    const contentLength = Number(response.headers.get("content-length"));
    if (
      Number.isFinite(contentLength) &&
      contentLength > MAX_JOB_DESCRIPTION_BYTES
    ) {
      throw new ResumeExtractionError(
        "The job description exceeds the 10 MB analysis limit."
      );
    }

    const reader = response.body.getReader();
    const chunks: Uint8Array[] = [];
    let totalBytes = 0;
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      totalBytes += value.byteLength;
      if (totalBytes > MAX_JOB_DESCRIPTION_BYTES) {
        await reader.cancel();
        throw new ResumeExtractionError(
          "The job description exceeds the 10 MB analysis limit."
        );
      }
      chunks.push(value);
    }
    if (totalBytes === 0) {
      throw new ResumeExtractionError("The stored job description is empty.");
    }
    const buffer = Buffer.concat(
      chunks.map((chunk) => Buffer.from(chunk))
    );
    const detectedFile = await fileTypeFromBuffer(buffer);
    if (!detectedFile || detectedFile.mime !== expectedMime) {
      throw new ResumeExtractionError(
        "The stored job description content does not match its PDF or DOCX metadata."
      );
    }
    const text = await extractResumeText(buffer, expectedMime);
    if (!text.trim()) {
      throw new ResumeExtractionError(
        "The stored job description contains no readable text."
      );
    }
    return text;
  } catch (error: unknown) {
    if (error instanceof ResumeExtractionError) throw error;
    if (controller.signal.aborted) {
      throw new ResumeExtractionError(
        "Cloudinary did not retrieve the private job description before the timeout."
      );
    }
    throw new ResumeExtractionError(
      "The private job description could not be retrieved or parsed."
    );
  } finally {
    clearTimeout(timeout);
  }
};

const createPrivateProfileSnapshot = (
  resume: ReturnType<typeof parseResumeText>
): Record<string, unknown> => ({
  skills: resume.skills,
  technicalSkills: resume.technicalSkills,
  education: resume.education,
  certifications: resume.certifications,
  workExperience: resume.workExperience,
  totalExperienceYears: resume.totalExperienceYears,
  experienceSource: resume.experienceSource,
  relevantExperienceYears: resume.relevantExperienceYears,
  projects: resume.projects,
  technologies: resume.technologies,
  achievements: resume.achievements,
});

const getSafeFailureReason = (error: unknown): string => {
  if (error instanceof ResumeExtractionError) return error.message;
  return "ATS analysis failed while parsing or matching the resume.";
};

export const processATSAnalysis = async (analysisId: string): Promise<void> => {
  const startedAt = new Date();
  const lease = randomUUID();
  const staleCutoff = new Date(startedAt.getTime() - ACTIVE_ANALYSIS_TIMEOUT_MS);
  const analysis = await ATSAnalysis.findOneAndUpdate(
    {
      _id: analysisId,
      $or: [
        { processingStatus: "pending" },
        {
          processingStatus: "processing",
          updatedAt: { $lt: staleCutoff },
        },
      ],
    },
    {
      $set: {
        processingStatus: "processing",
        processingLease: lease,
      },
      $unset: { failureReason: "" },
      $push: {
        processingAttempts: {
          startedAt,
          status: "processing",
        },
      },
    },
    { new: true, runValidators: true }
  ).select("+processingLease");
  if (!analysis) return;

  try {
    const [application, candidate, job, resume, jdVersion] = await Promise.all([
      Application.findById(analysis.application),
      Candidate.findById(analysis.candidate),
      Job.findById(analysis.job),
      Resume.findById(analysis.resume).select("+storageKey"),
      analysis.jdVersion
        ? JobVersion.findById(analysis.jdVersion).select("+originalJDFile")
        : Promise.resolve(null),
    ]);

    if (!application || !candidate || !job || !resume) {
      throw new ResumeExtractionError(
        "The application, candidate, job, or resume is no longer available."
      );
    }
    if (
      application.candidate.toString() !== candidate._id.toString() ||
      application.job.toString() !== job._id.toString() ||
      resume.candidate.toString() !== candidate._id.toString() ||
      !jdVersion ||
      !analysis.jdVersion ||
      !application.jdVersion ||
      application.jdVersion.toString() !== jdVersion._id.toString() ||
      analysis.jdVersion.toString() !== jdVersion._id.toString() ||
      application.jdVersionNumber !== jdVersion.version ||
      jdVersion.job.toString() !== job._id.toString() ||
      analysis.jobVersion !==
        `${jdVersion._id.toString()}:v${jdVersion.version}` ||
      (application.resume &&
        application.resume.toString() !== resume._id.toString()) ||
      (application.resumeVersion !== undefined &&
        application.resumeVersion !== resume.version)
    ) {
      throw new ResumeExtractionError(
        "The application, candidate, job, and resume relationships no longer match."
      );
    }

    const fileBuffer = await getPrivateResumeBuffer(
      resume.storageKey,
      resume.originalFileName,
      resume.mimeType,
      resume.fileSize
    );
    const detectedFile = await fileTypeFromBuffer(fileBuffer);
    if (!detectedFile || detectedFile.mime !== resume.mimeType) {
      throw new ResumeExtractionError(
        "The stored resume content does not match its PDF or DOCX metadata."
      );
    }
    const resumeText = await extractResumeText(fileBuffer, resume.mimeType);
    const parsedResume = parseResumeText(resumeText);
    let analysisJobSnapshot = analysis.jobSnapshot;
    if (jdVersion?.originalJDFile) {
      if (!jdVersion.originalJDFormat || !jdVersion.originalJDFileName) {
        throw new ResumeExtractionError(
          "The stored job description file metadata is incomplete."
        );
      }
      const originalJDText = await getPrivateJobDescriptionText(
        jdVersion.originalJDFile,
        jdVersion.originalJDFileName,
        jdVersion.originalJDFormat,
        jdVersion.originalJDFileSize ?? 0
      );
      analysisJobSnapshot = {
        ...analysisJobSnapshot,
        publicJD: [analysisJobSnapshot.publicJD, originalJDText]
          .filter(Boolean)
          .join("\n")
          .slice(0, 40_000),
      };
    }
    const parsedJob = parseJobRequirements(analysisJobSnapshot);
    const matches = matchResumeToJob(
      parsedResume,
      {
        totalExperience: analysis.candidateExperience,
        relevantExperience: analysis.candidateRelevantExperience,
      },
      parsedJob
    );
    const scoring = scoreATSMatch(
      matches,
      parsedJob,
      parsedResume,
      analysis.analysisConfiguration
    );

    const completedAt = new Date();
    const completion = await ATSAnalysis.updateOne(
      {
        _id: analysis._id,
        processingLease: lease,
        processingAttempts: {
          $elemMatch: { startedAt, status: "processing" },
        },
      },
      {
        $set: {
          overallScore: scoring.overallScore,
          scoreBand: scoring.scoreBand,
          categoryScores: scoring.categoryScores,
          categoryWeights: analysis.analysisConfiguration.weights,
          matchedSkills: matches.matchedSkills,
          partialSkillMatches: matches.partialSkillMatches,
          missingSkills: matches.missingSkills,
          technologiesAnalysis: matches.technologiesAnalysis,
          experienceAnalysis: matches.experienceAnalysis,
          educationAnalysis: matches.educationAnalysis,
          certificationsAnalysis: matches.certificationsAnalysis,
          responsibilitiesAnalysis: matches.responsibilitiesAnalysis,
          otherRequirementsAnalysis: matches.otherRequirementsAnalysis,
          requirementEvidence: matches.requirementEvidence,
          mandatoryRequirements: matches.mandatoryRequirements,
          extractedProfile: createPrivateProfileSnapshot(parsedResume),
          automatedSummary: scoring.automatedSummary,
          suggestedScreeningQuestions: scoring.suggestedScreeningQuestions,
          confidence: scoring.confidence,
          processingStatus: "completed",
          manualReviewRequired: false,
          "processingAttempts.$.status": "completed",
          "processingAttempts.$.completedAt": completedAt,
        },
        $unset: {
          processingLease: "",
          failureReason: "",
          "processingAttempts.$.failureReason": "",
        },
      }
    );
    if (completion.modifiedCount === 0) return;

    await createAuditLog({
      user: analysis.initiatedBy.toString(),
      action: "UPDATE",
      module: "ATS",
      description: "ATS analysis completed",
      entityId: analysis._id.toString(),
      metadata: {
        applicationId: analysis.application.toString(),
        scoreBand: scoring.scoreBand,
        overallScore: scoring.overallScore,
      },
    });
  } catch (error: unknown) {
    const failureReason = getSafeFailureReason(error);
    const completedAt = new Date();
    const failure = await ATSAnalysis.updateOne(
      {
        _id: analysis._id,
        processingLease: lease,
        processingAttempts: {
          $elemMatch: { startedAt, status: "processing" },
        },
      },
      {
        $set: {
          processingStatus: "failed",
          manualReviewRequired: true,
          failureReason,
          "processingAttempts.$.status": "failed",
          "processingAttempts.$.completedAt": completedAt,
          "processingAttempts.$.failureReason": failureReason,
        },
        $unset: { processingLease: "" },
      }
    );
    if (failure.modifiedCount === 0) return;

    await createAuditLog({
      user: analysis.initiatedBy.toString(),
      action: "UPDATE",
      module: "ATS",
      description: "ATS analysis failed",
      entityId: analysis._id.toString(),
      metadata: {
        applicationId: analysis.application.toString(),
        reason: failureReason,
      },
    });
  }
};

const findAccessibleAnalysis = async (
  analysisId: string,
  access: ApplicationAccessContext
): Promise<IATSAnalysis> => {
  if (!mongoose.Types.ObjectId.isValid(analysisId)) {
    throw createError("Invalid ATS analysis ID", 400);
  }
  const analysis = await ATSAnalysis.findById(analysisId);
  if (!analysis) throw createError("ATS analysis not found", 404);
  await getApplicationForAccess(analysis.application.toString(), access);
  return analysis;
};

export const getATSAnalysisForApplication = async (
  applicationId: string,
  access: ApplicationAccessContext
): Promise<IATSAnalysis> => {
  const application = await getApplicationForAccess(applicationId, access);
  const analysis = await ATSAnalysis.findOne({
    application: application._id,
    processingStatus: { $in: ["completed", "failed", "processing", "pending"] },
  })
    .sort({ createdAt: -1 })
    .populate("recruiterNotes.recruiter", "name")
    .populate("recruiterAssessment.recruiter", "name");
  if (!analysis) throw createError("ATS analysis not found", 404);
  return analysis;
};

export const getATSAnalysisHistory = async (
  applicationId: string,
  access: ApplicationAccessContext,
  page: number,
  limit: number
) => {
  const application = await getApplicationForAccess(applicationId, access);
  const query = { application: application._id };
  const [analyses, total] = await Promise.all([
    ATSAnalysis.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    ATSAnalysis.countDocuments(query),
  ]);
  return {
    analyses,
    pagination: {
      total,
      page,
      limit,
      totalPages: Math.ceil(total / limit),
    },
  };
};

export interface ATSResultsFilters {
  page: number;
  limit: number;
  jobId?: string;
  scoreBand?: ATSScoreBandKey;
  status?: ATSProcessingStatus;
  startDate?: string;
  endDate?: string;
}

export const getATSResults = async (
  filters: ATSResultsFilters,
  access: ApplicationAccessContext
) => {
  const accessibleJobIds = await getAccessibleJobIds(access);
  const analysisMatch: FilterQuery<IATSAnalysis> = {};
  if (filters.jobId && accessibleJobIds === null) {
    analysisMatch.job = filters.jobId;
  } else if (filters.jobId && accessibleJobIds !== null) {
    analysisMatch.job = {
      $in: accessibleJobIds.filter(
        (jobId) => jobId.toString() === filters.jobId
      ),
    };
  } else if (accessibleJobIds !== null) {
    analysisMatch.job = { $in: accessibleJobIds };
  }
  const createdAt: { $gte?: Date; $lt?: Date } = {};
  if (filters.startDate) {
    createdAt.$gte = new Date(`${filters.startDate}T00:00:00.000Z`);
  }
  if (filters.endDate) {
    createdAt.$lt = new Date(
      new Date(`${filters.endDate}T00:00:00.000Z`).getTime() +
        24 * 60 * 60 * 1000
    );
  }
  if (Object.keys(createdAt).length) analysisMatch.createdAt = createdAt;
  const latestFilter: FilterQuery<IATSAnalysis> = {};
  if (filters.scoreBand) latestFilter.scoreBand = filters.scoreBand;
  if (filters.status) latestFilter.processingStatus = filters.status;

  const [pageResult] = await ATSAnalysis.aggregate<{
    rows: Array<{ _id: Types.ObjectId }>;
    total: Array<{ count: number }>;
  }>([
    { $match: analysisMatch },
    { $sort: { createdAt: -1 } },
    {
      $group: {
        _id: "$application",
        analysis: { $first: "$$ROOT" },
      },
    },
    { $replaceRoot: { newRoot: "$analysis" } },
    ...(Object.keys(latestFilter).length
      ? [{ $match: latestFilter }]
      : []),
    {
      $facet: {
        rows: [
          { $sort: { createdAt: -1 } },
          { $skip: (filters.page - 1) * filters.limit },
          { $limit: filters.limit },
          { $project: { _id: 1 } },
        ],
        total: [{ $count: "count" }],
      },
    },
  ]);
  const analysisIds = pageResult?.rows.map((row) => row._id) ?? [];
  const [analyses] = await Promise.all([
    ATSAnalysis.find({ _id: { $in: analysisIds } })
      .select(
        "-extractedProfile -requirementEvidence.evidence -jobSnapshot.publicJD"
      )
      .populate("candidate", "fullName email")
      .populate("job", "jobId jobTitle recruiterOwner client")
      .sort({ createdAt: -1 })
  ]);

  const total = pageResult?.total[0]?.count ?? 0;
  return {
    analyses,
    pagination: {
      total,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.ceil(total / filters.limit),
    },
  };
};

export const addATSRecruiterNote = async (
  applicationId: string,
  recruiterId: string,
  note: string,
  access: ApplicationAccessContext
): Promise<IATSAnalysis> => {
  const application = await getApplicationForAccess(applicationId, access);
  const analysis = await ATSAnalysis.findOne({
    application: application._id,
  }).sort({ createdAt: -1 });
  if (!analysis) throw createError("ATS analysis not found", 404);

  analysis.recruiterNotes.push({
    recruiter: new mongoose.Types.ObjectId(recruiterId),
    note: note.trim(),
    createdAt: new Date(),
  });
  await analysis.save();
  await analysis.populate("recruiterNotes.recruiter", "name");
  return analysis;
};

export const overrideATSAssessment = async (
  analysisId: string,
  recruiterId: string,
  data: {
    decision: "shortlist" | "review" | "reject";
    score?: number;
    reason: string;
  },
  access: ApplicationAccessContext
): Promise<IATSAnalysis> => {
  const analysis = await findAccessibleAnalysis(analysisId, access);
  analysis.recruiterAssessment = {
    recruiter: new mongoose.Types.ObjectId(recruiterId),
    decision: data.decision,
    score: data.score,
    reason: data.reason.trim(),
    updatedAt: new Date(),
  };
  await analysis.save();
  await analysis.populate("recruiterAssessment.recruiter", "name");
  return analysis;
};

export const queueATSRetry = async (
  applicationId: string,
  access: ApplicationAccessContext
): Promise<ATSAnalysisRequest> => {
  const application = await getApplicationForAccess(applicationId, access);
  const latest = await ATSAnalysis.findOne({
    application: application._id,
  }).sort({ createdAt: -1 });
  if (!latest || latest.processingStatus !== "failed") {
    throw createError("Only a failed ATS analysis can be retried", 409);
  }
  return requestATSAnalysis(applicationId, access, { force: true });
};

export const reprocessATSAnalysis = async (
  applicationId: string,
  access: ApplicationAccessContext
): Promise<ATSAnalysisRequest> => {
  return requestATSAnalysis(applicationId, access, { force: true });
};

