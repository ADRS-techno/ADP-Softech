import mongoose, { Types } from "mongoose";
import JobDescription from "../models/JobDescription";
import {
  uploadJobDescriptionToCloudinary,
  deleteFromCloudinary,
  generateJobDescriptionDownloadUrl,
} from "../storage/storage.service";
import type { JobDescriptionCreateInput, JobDescriptionUpdateInput } from "../validators/jobDescription.validator";
import type { JobAccessContext } from "./job.service";

const notFoundMessage = "Job description not found";

export interface ParsedJDToJobInput {
  jobDescriptionId: string;
  jobId?: string;
  overrides?: Partial<JobDescriptionCreateInput>;
}

export const createJobDescription = async (
  input: JobDescriptionCreateInput,
  access: JobAccessContext
): Promise<mongoose.Document & JobDescriptionCreateInput> => {
  const doc = await JobDescription.create({
    ...input,
    createdBy: new Types.ObjectId(access.userId),
    updatedBy: new Types.ObjectId(access.userId),
  });
  return doc;
};

export const getJobDescriptionById = async (
  id: string,
  access: JobAccessContext
): Promise<mongoose.Document & JobDescriptionCreateInput> => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw Object.assign(new Error("Invalid job description ID"), { statusCode: 400 });
  }

  const query = JobDescription.findById(id);

  if (access.role !== "super_admin") {
    query.where("createdBy").equals(new Types.ObjectId(access.userId));
  }

  const doc = await query.populate("client", "companyName").populate("createdBy", "name email");
  if (!doc) {
    throw Object.assign(new Error(notFoundMessage), { statusCode: 404 });
  }
  return doc;
};

export const getJobDescriptions = async (
  access: JobAccessContext,
  filters: {
    source?: string;
    parsingStatus?: string;
    page?: number;
    limit?: number;
    sortBy?: string;
    sortOrder?: "asc" | "desc";
  } = {}
): Promise<{
  total: number;
  page: number;
  limit: number;
  totalPages: number;
  jobDescriptions: (mongoose.Document & JobDescriptionCreateInput)[];
}> => {
  const { source, parsingStatus, page = 1, limit = 20, sortBy = "createdAt", sortOrder = "desc" } = filters;

  const query: Record<string, unknown> = {};
  if (access.role !== "super_admin") {
    query.createdBy = new Types.ObjectId(access.userId);
  }
  if (source) query.source = source;
  if (parsingStatus) query.parsingStatus = parsingStatus;

  const sort: Record<string, 1 | -1> = { [sortBy]: sortOrder === "asc" ? 1 : -1 };

  const skip = (page - 1) * limit;

  const [jobDescriptions, total] = await Promise.all([
    JobDescription.find(query)
      .sort(sort)
      .skip(skip)
      .limit(limit)
      .populate("client", "companyName")
      .populate("createdBy", "name email"),
    JobDescription.countDocuments(query),
  ]);

  return {
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
    jobDescriptions,
  };
};

export const updateJobDescription = async (
  id: string,
  input: JobDescriptionUpdateInput,
  access: JobAccessContext
): Promise<mongoose.Document & JobDescriptionCreateInput> => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw Object.assign(new Error("Invalid job description ID"), { statusCode: 400 });
  }

  const query = JobDescription.findById(id);
  if (access.role !== "super_admin") {
    query.where("createdBy").equals(new Types.ObjectId(access.userId));
  }

  const doc = await query;
  if (!doc) {
    throw Object.assign(new Error(notFoundMessage), { statusCode: 404 });
  }

  Object.assign(doc, input);
  doc.updatedBy = new Types.ObjectId(access.userId);
  await doc.save();

  return doc;
};

export const deleteJobDescription = async (
  id: string,
  access: JobAccessContext
): Promise<mongoose.Document & JobDescriptionCreateInput> => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw Object.assign(new Error("Invalid job description ID"), { statusCode: 400 });
  }

  const query = JobDescription.findById(id);
  if (access.role !== "super_admin") {
    query.where("createdBy").equals(new Types.ObjectId(access.userId));
  }

  const doc = await query;
  if (!doc) {
    throw Object.assign(new Error(notFoundMessage), { statusCode: 404 });
  }

  if (doc.rawJdFile?.storageKey) {
    try {
      await deleteFromCloudinary(doc.rawJdFile.storageKey);
    } catch {
      // Ignore cleanup failures
    }
  }

  await doc.deleteOne();
  return doc;
};

export const uploadJobDescriptionFile = async (
  id: string,
  file: Express.Multer.File,
  access: JobAccessContext
): Promise<{ storageKey: string; originalFileName: string; mimeType: string; fileSize: number }> => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw Object.assign(new Error("Invalid job description ID"), { statusCode: 400 });
  }

  const query = JobDescription.findById(id);
  if (access.role !== "super_admin") {
    query.where("createdBy").equals(new Types.ObjectId(access.userId));
  }

  const doc = await query;
  if (!doc) {
    throw Object.assign(new Error(notFoundMessage), { statusCode: 404 });
  }

  const ext = (file.originalname.split(".").pop()?.toLowerCase() || "pdf") as "pdf" | "doc" | "docx";
  const fileFormat = (["pdf", "doc", "docx"].includes(ext) ? ext : "pdf") as "pdf" | "doc" | "docx";

  const uploadResult = await uploadJobDescriptionToCloudinary(file.buffer, file.originalname, fileFormat);

  if (doc.rawJdFile?.storageKey) {
    try {
      await deleteFromCloudinary(doc.rawJdFile.storageKey);
    } catch {
      // Ignore cleanup failures
    }
  }

  doc.rawJdFile = {
    storageKey: uploadResult.public_id,
    originalFileName: file.originalname,
    mimeType: file.mimetype,
    fileSize: file.size,
    format: fileFormat,
  };
  doc.updatedBy = new Types.ObjectId(access.userId);
  await doc.save();

  return {
    storageKey: uploadResult.public_id,
    originalFileName: file.originalname,
    mimeType: file.mimetype,
    fileSize: file.size,
  };
};

export const downloadJobDescriptionFile = async (
  id: string,
  access: JobAccessContext
): Promise<{ url: string; fileName: string; mimeType: string }> => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw Object.assign(new Error("Invalid job description ID"), { statusCode: 400 });
  }

  const query = JobDescription.findById(id);
  if (access.role !== "super_admin") {
    query.where("createdBy").equals(new Types.ObjectId(access.userId));
  }

  const doc = await query;
  if (!doc) {
    throw Object.assign(new Error(notFoundMessage), { statusCode: 404 });
  }

  if (!doc.rawJdFile?.storageKey) {
    throw Object.assign(new Error("No file attached to this job description"), { statusCode: 404 });
  }

  const ext = (doc.rawJdFile.format || "pdf") as "pdf" | "doc" | "docx";
  const fileFormat = (["pdf", "doc", "docx"].includes(ext) ? ext : "pdf") as "pdf" | "doc" | "docx";
  const url = generateJobDescriptionDownloadUrl(doc.rawJdFile.storageKey, fileFormat);

  return {
    url,
    fileName: doc.rawJdFile.originalFileName || `job-description-${doc._id}`,
    mimeType: doc.rawJdFile.mimeType || "application/octet-stream",
  };
};

export const convertJobDescriptionToJob = async (
  input: ParsedJDToJobInput,
  access: JobAccessContext
): Promise<{ jobId: string; jobDescriptionId: string }> => {
  const { jobDescriptionId, overrides = {} } = input;

  const jd = await getJobDescriptionById(jobDescriptionId, access);

  if (jd.parsingStatus === "failed") {
    throw Object.assign(new Error("Cannot create job from failed parsing"), { statusCode: 400 });
  }

  const { createJob } = await import("./job.service");

  const jobData = {
    jobTitle: jd.jobTitle ?? "",
    client: jd.client ?? overrides.client ?? "",
    location: jd.location ?? "",
    workMode: jd.workMode ?? "onsite",
    engagementType: jd.employmentType ?? "permanent",
    minExperience: jd.experienceMin ?? 0,
    maxExperience: jd.experienceMax ?? jd.experienceMin ?? 0,
    mandatorySkills: jd.skills ?? [],
    preferredSkills: overrides.preferredSkills ?? [],
    publicJD: jd.description ?? jd.responsibilities ?? "",
    responsibilities: jd.responsibilities ?? "",
    education: jd.education ?? "",
    workTimings: jd.workTimings ?? "",
    timeZone: jd.timeZone ?? "",
    eligibility: jd.benefits ?? "",
    positions: jd.numberOfOpenings ?? 1,
    deadline: jd.deadline ? new Date(jd.deadline) : undefined,
    budget: jd.salaryMin && jd.salaryMax
      ? `${jd.currency || "INR"} ${jd.salaryMin} - ${jd.salaryMax}`
      : jd.salaryMin
        ? `${jd.currency || "INR"} ${jd.salaryMin}+`
        : "",
    showBudgetPublicly: false,
    status: "draft" as const,
    isPublished: false,
    ...overrides,
  };

  const job = await createJob(jobData, access);

  await updateJobDescription(jobDescriptionId, { parsingStatus: "completed" }, access);

  return {
    jobId: job._id.toString(),
    jobDescriptionId,
  };
};

const BATCH_ID_PREFIX = "batch-";

export const bulkParseJobDescriptions = async (
  files: Express.Multer.File[],
  access: JobAccessContext,
  options: { source: "excel" | "csv" | "google_sheets" } = { source: "excel" }
): Promise<Array<{ jobDescription: mongoose.Document & JobDescriptionCreateInput; warnings: string[]; batchId: string }>> => {
  const batchId = `${BATCH_ID_PREFIX}${uuidv4()}`;
  const results = [];

  for (const file of files) {
    try {
      const { extractTextFromDocument } = await import("../utils/documentText");
      const text = await extractTextFromDocument(file.buffer, file.mimetype);

      const { parseJobDescription } = await import("./jdParsing.service");
      const parsed = await parseJobDescription({ text });

      const jdInput: JobDescriptionCreateInput = {
        ...parsed.fields,
        rawJdText: parsed.rawJdText,
        source: options.source,
        parsingStatus: parsed.parsingStatus,
        rawJdFile: {
          storageKey: "",
          originalFileName: file.originalname,
          mimeType: file.mimetype,
          fileSize: file.size,
          format: file.originalname.split(".").pop()?.toLowerCase() || "unknown",
        },
      };

      const created = await createJobDescription({ ...jdInput, batchId }, access);
      results.push({ jobDescription: created, warnings: parsed.warnings, batchId });
    } catch (error) {
      const failedJd = await createJobDescription({
        rawJdText: "",
        source: options.source,
        parsingStatus: "failed",
        batchId,
        rawJdFile: {
          storageKey: "",
          originalFileName: file.originalname,
          mimeType: file.mimetype,
          fileSize: file.size,
          format: file.originalname.split(".").pop()?.toLowerCase() || "unknown",
        },
      }, access);

      results.push({
        jobDescription: failedJd,
        warnings: [error instanceof Error ? error.message : "Parsing failed"],
        batchId,
      });
    }
  }

  return results;
};