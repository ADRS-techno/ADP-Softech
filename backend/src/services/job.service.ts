
import mongoose, { type FilterQuery } from "mongoose";
import Job, { type IJob } from "../models/Job";
import JobVersion, { type IJobVersion } from "../models/JobVersion";
import Client from "../models/Client";
import User, { type UserRole } from "../models/User";
import {
  generateJobDescriptionDownloadUrl,
  uploadJobDescriptionToCloudinary,
} from "../storage/storage.service";
import { v2 as cloudinary } from "cloudinary";
import {
  createJobVersion,
  ensureCurrentJobVersion,
  type OriginalJDFileMetadata,
} from "./jobVersion.service";
import { generateJobId } from "./jobId.service";

export interface JobAccessContext {
  userId: string;
  role: UserRole;
}

export interface PublicJob {
  id: string;
  jobId: string;
  title: string;
  location: string;
  employmentType: string;
  workMode: WorkModeLabel;
  experience: string;
  experienceRange: string;
  deadline: string | null;
  status: "active" | "on_hold" | "closed" | "draft" | "archived";
  summary: string;
  description: string;
  responsibilities: string[];
  requirements: string[];
  skills: string[];
  isPublished: true;
  isActive: boolean;
  postedDate: string;
  positions: number;
  workTimings?: string;
  timeZone?: string;
  budget?: string;
}

type WorkModeLabel = "remote" | "hybrid" | "onsite";

export interface PublishedJobsFilters {
  page?: number;
  limit?: number;
  search?: string;
  location?: string;
  workMode?: WorkModeLabel;
}

const jobAccessFilter = (
  access: JobAccessContext,
  id?: string
): FilterQuery<IJob> => {
  const filter: FilterQuery<IJob> = {};

  if (id) {
    filter._id = id;
  }

  if (access.role !== "super_admin") {
    filter.recruiterOwner = access.userId;
  }

  return filter;
};

const validateJobId = (id: string) => {
  if (!mongoose.Types.ObjectId.isValid(id)) {
    throw new Error("Invalid job ID");
  }
};

const validateJobData = (data: any, partial = false) => {
  const validatedData = { ...data };
  const requiredStringFields = [
    ["jobTitle", "Job title"],
    ["location", "Location"],
  ] as const;

  for (const [field, label] of requiredStringFields) {
    if (partial && data[field] === undefined) {
      continue;
    }

    if (typeof data[field] !== "string" || !data[field].trim()) {
      throw new Error(`${label} is required`);
    }

    validatedData[field] = data[field].trim();
  }

  for (const [field, label] of [
    ["minExperience", "Minimum experience"],
    ["maxExperience", "Maximum experience"],
  ] as const) {
    if (partial && data[field] === undefined) {
      continue;
    }

    if (
      typeof data[field] !== "number" ||
      !Number.isFinite(data[field]) ||
      data[field] < 0
    ) {
      throw new Error(`${label} must be a non-negative number`);
    }
  }

  if (!partial || data.positions !== undefined) {
    if (
      !Number.isInteger(data.positions) ||
      data.positions < 1
    ) {
      throw new Error("Positions must be a positive integer");
    }
  }

  if (!partial || data.mandatorySkills !== undefined) {
    if (
      !Array.isArray(data.mandatorySkills) ||
      data.mandatorySkills.length === 0 ||
      data.mandatorySkills.some(
        (skill: unknown) => typeof skill !== "string" || !skill.trim()
      )
    ) {
      throw new Error("At least one mandatory skill is required");
    }

    validatedData.mandatorySkills = data.mandatorySkills.map(
      (skill: string) => skill.trim()
    );
  }

  if (
    (!partial || data.workMode !== undefined) &&
    !["remote", "hybrid", "onsite"].includes(data.workMode)
  ) {
    throw new Error("Invalid work mode");
  }

  if (
    (!partial || data.engagementType !== undefined) &&
    !["permanent", "contract", "contract_to_hire", "other"].includes(
      data.engagementType
    )
  ) {
    throw new Error("Invalid engagement type");
  }

  if (data.budget !== undefined) {
    if (typeof data.budget !== "string") {
      throw new Error("Budget must be a string");
    }

    validatedData.budget = data.budget.trim();
  }

  return validatedData;
};

const JD_VERSIONED_FIELDS = [
  "jobTitle",
  "client",
  "publicJD",
  "minExperience",
  "maxExperience",
  "mandatorySkills",
  "preferredSkills",
  "responsibilities",
  "education",
  "location",
  "workMode",
  "workTimings",
  "timeZone",
  "engagementType",
  "budget",
  "showBudgetPublicly",
  "eligibility",
  "positions",
  "deadline",
  "recruiterOwner",
] as const;

const normalizeJDValue = (value: unknown, field: string): string => {
  if (value instanceof Date) return value.toISOString();
  if (typeof value === "string") return value;
  if (
    field === "deadline" &&
    typeof value === "string" &&
    value.trim()
  ) {
    const date = new Date(value);
    if (!Number.isNaN(date.getTime())) return date.toISOString();
  }
  if (
    value &&
    typeof value === "object" &&
    "toString" in value &&
    typeof value.toString === "function"
  ) {
    return value.toString();
  }
  return JSON.stringify(value);
};

const hasJDContentChange = (job: IJob, data: Record<string, unknown>) =>
  JD_VERSIONED_FIELDS.some(
    (field) =>
      data[field] !== undefined &&
      normalizeJDValue(job.get(field), field) !==
        normalizeJDValue(data[field], field)
  );

// Create Job
export const createJob = async (
  data: any,
  access: JobAccessContext
) => {
  const validatedData = validateJobData(data);

  if (access.role === "recruiter") {
    validatedData.recruiterOwner = access.userId;
  }

  if (!validatedData.client) {
    const defaultClient =
      (await Client.findOne({ status: "active" }).sort({ createdAt: 1 })) ??
      (await Client.findOne().sort({ createdAt: 1 })) ??
      (await Client.findOneAndUpdate(
        { contactEmail: "recruitment@adpsoftech.com" },
        {
          $setOnInsert: {
            companyName: "ADP Softech",
            contactPerson: "Recruitment Desk",
            contactEmail: "recruitment@adpsoftech.com",
            confidentiality: true,
            status: "active",
          },
        },
        { upsert: true, new: true }
      ));
    if (!defaultClient) {
      throw new Error("Client not found");
    }
    validatedData.client = defaultClient._id;
  } else {
    if (!mongoose.Types.ObjectId.isValid(validatedData.client)) {
      throw new Error("Invalid client ID");
    }

    // Check if client exists
    const clientExists = await Client.findById(validatedData.client);

    if (!clientExists) {
      throw new Error("Client not found");
    }
  }

  const jobId = await generateJobId();

  // Check recruiter if assigned
  if (validatedData.recruiterOwner) {
    const recruiterExists = await User.findById(validatedData.recruiterOwner);

    if (!recruiterExists) {
      throw new Error("Recruiter not found");
    }
  }

  const session = await mongoose.startSession();
  try {
    const createdJob = await session.withTransaction(async () => {
      const [job] = await Job.create(
        [{ 
          ...validatedData, 
          jobId, 
          currentJDVersion: 1,
          // Default to active status if publicJD is provided (AI-parsed jobs)
          status: validatedData.publicJD ? "active" : validatedData.status ?? "draft",
        }],
        { session }
      );
      await createJobVersion(job, access.userId, undefined, session);
      return job;
    });
    if (!createdJob) throw new Error("Job could not be created");
    return createdJob;
  } finally {
    await session.endSession();
  }
};

// Get All Jobs
export const getAllJobs = async (access: JobAccessContext) => {
  return await Job.find(jobAccessFilter(access))
    .populate("client", "companyName")
    .populate("recruiterOwner", "name email")
    .sort({ createdAt: -1 });
};

const formatExperience = (min: number, max: number): string => {
  if (min === max) return `${min} Year${min === 1 ? "" : "s"}`;
  if (max === 0) return `${min}+ Years`;
  return `${min}-${max} Years`;
};

/**
 * Clean job description text by removing formatting artifacts and unwanted patterns
 */
const cleanDescription = (text: string): string => {
  if (!text) return "";
  
  let cleaned = text
    // Remove markdown bold/italic markers
    .replace(/\*\*+/g, '')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/__+/g, '')
    .replace(/_([^_]+)_/g, '$1')
    // Remove leading dashes, bullets, and special markers from each line
    .replace(/^[\s\-–—•●▪◦]+/gm, '')
    .trim();
  
  // Split into lines and filter out metadata lines
  const lines = cleaned.split(/\r?\n/);
  const filteredLines = lines.filter(line => {
    const trimmed = line.trim();
    if (!trimmed) return false;
    
    // Filter out budget lines
    if (/^Budget[\s:*-]*\d+/i.test(trimmed)) return false;
    if (/\d+[KLkl]?\s*(?:PM|LPM)\s*[+]?\s*(?:GST)?/i.test(trimmed)) return false;
    
    // Filter out experience lines
    if (/^Exp(?:erience)?[\s:*-]*\d+/i.test(trimmed)) return false;
    if (/^\d+[\s]*[\+]?\s*(?:years?|yrs)/i.test(trimmed)) return false;
    
    // Filter out location lines that are standalone
    if (/^Location[\s:*-]/i.test(trimmed)) return false;
    
    // Filter out duration/contract lines
    if (/^Duration[\s:*-]/i.test(trimmed)) return false;
    if (/^Contract[\s:*-]/i.test(trimmed)) return false;
    
    // Filter out shift timing lines
    if (/^Shift[\s:*-]/i.test(trimmed)) return false;
    if (/^(?:Time|Timing)[\s:*-]/i.test(trimmed)) return false;
    
    // Filter out "TBD" only lines
    if (/^TBD$/i.test(trimmed)) return false;

    // Filter out greetings, sign-offs and separator lines
    if (/^(?:good\s+(morning|afternoon|evening|day)|hello\b|hi\s+(team|there|all|everyone)|dear\s+(hiring|team|sir|madam|all)|greetings\b|hey\s+(there|team|all))/i.test(trimmed)) return false;
    if (/^(?:thanks(?:\s+you)?|thank\s+you|regards|best\s+regards|warm\s+regards|cheers|sincerely)\b/i.test(trimmed)) return false;
    if (/^[-=*_~]{3,}$/.test(trimmed)) return false;

    // Filter out standalone role/position lines
    if (/^(?:Role|Position|Job\s*Title|Title|Designation)[\s:*-]/i.test(trimmed)) return false;

    // Filter out other metadata lines (values live in their own fields)
    if (/^(?:Salary|CTC|Compensation|Department|Company(?:\s+Name)?|Client|Employment\s+Type|Job\s+Type|Work\s+Mode|Deployment(?:\s+Type)?|Engagement|Domain|Contract\s+Duration|Notice\s+Period|Skills?|Job\s+Code|Job\s+ID|Email|Phone|Contact)[\s:*-]/i.test(trimmed)) return false;

    return true;
  });
  
  return filteredLines
    .join('\n')
    .replace(/\s+/g, ' ')
    .replace(/\n\s*\n\s*\n+/g, '\n\n')
    .trim();
};

const toPublicJob = (job: IJob): PublicJob => {
  const rawDescription = job.publicJD?.trim() ?? "";
  const description = cleanDescription(rawDescription);
  const skills = [...new Set([...job.mandatorySkills, ...job.preferredSkills])];
  const requirements = [
    ...job.mandatorySkills,
    ...(job.education ? [job.education] : []),
    ...(job.eligibility ? [job.eligibility] : []),
  ];

  return {
    id: job.jobId,
    jobId: job.jobId,
    title: job.jobTitle,
    location: job.location,
    employmentType: job.engagementType,
    workMode: job.workMode,
    experience: formatExperience(job.minExperience, job.maxExperience),
    experienceRange: formatExperience(job.minExperience, job.maxExperience),
    deadline: job.deadline?.toISOString() ?? null,
    status: job.status,
    summary: description.slice(0, 240),
    description,
    responsibilities:
      job.responsibilities
        ?.split(/\r?\n/)
        .map((item) => item.trim())
        .filter(Boolean) ?? [],
    requirements,
    skills,
    isPublished: true,
    isActive: job.status === "active",
    postedDate: job.createdAt.toISOString(),
    positions: job.positions,
    ...(job.workTimings ? { workTimings: job.workTimings } : {}),
    ...(job.timeZone ? { timeZone: job.timeZone } : {}),
    ...(job.showBudgetPublicly && job.budget ? { budget: job.budget } : {}),
  };
};

const getPublishedJobBaseFilter = (): FilterQuery<IJob> => ({
  isPublished: true,
  status: { $in: ["active", "on_hold", "closed"] },
  $or: [
    { deadline: { $exists: false } },
    { deadline: null },
    { deadline: { $gte: new Date() } },
  ],
});

export const getPublishedJobs = async (
  filters: PublishedJobsFilters
): Promise<{
  jobs: PublicJob[];
  total: number;
  page: number;
  limit: number;
  totalPages: number;
}> => {
  const page = filters.page ?? 1;
  const limit = filters.limit ?? 20;
  const conditions: FilterQuery<IJob>[] = [getPublishedJobBaseFilter()];

  if (filters.search) {
    const search = filters.search.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
    conditions.push({
      $or: [
        { jobId: { $regex: search, $options: "i" } },
        { jobTitle: { $regex: search, $options: "i" } },
        { location: { $regex: search, $options: "i" } },
        { publicJD: { $regex: search, $options: "i" } },
        { mandatorySkills: { $regex: search, $options: "i" } },
        { preferredSkills: { $regex: search, $options: "i" } },
      ],
    });
  }
  if (filters.location) {
    conditions.push({
      location: {
        $regex: filters.location.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"),
        $options: "i",
      },
    });
  }
  if (filters.workMode) conditions.push({ workMode: filters.workMode });

  const query: FilterQuery<IJob> = { $and: conditions };
  const [jobs, total] = await Promise.all([
    Job.find(query)
      .sort({ createdAt: -1 })
      .skip((page - 1) * limit)
      .limit(limit),
    Job.countDocuments(query),
  ]);

  return {
    jobs: jobs.map(toPublicJob),
    total,
    page,
    limit,
    totalPages: Math.ceil(total / limit),
  };
};

export const getPublishedJobByJobId = async (
  jobId: string
): Promise<PublicJob | null> => {
  const job = await Job.findOne({
    jobId: jobId.toUpperCase(),
    ...getPublishedJobBaseFilter(),
  });
  return job ? toPublicJob(job) : null;
};

// Get Job By ID
export const getJobById = async (
  id: string,
  access: JobAccessContext
) => {
  validateJobId(id);

  const job = await Job.findOne(jobAccessFilter(access, id))
    .populate("client", "companyName")
    .populate("recruiterOwner", "name email");

  if (!job) {
    throw new Error("Job not found");
  }

  return job;
};

// Update Job
export const updateJob = async (
  id: string,
  data: any,
  access: JobAccessContext
) => {
  validateJobId(id);
  const validatedData = validateJobData(data, true);

  if (access.role === "recruiter") {
    delete validatedData.recruiterOwner;
  }

  if (validatedData.client !== undefined) {
    if (!mongoose.Types.ObjectId.isValid(validatedData.client)) {
      throw new Error("Invalid client ID");
    }

    const clientExists = await Client.findById(validatedData.client);
    if (!clientExists) {
      throw new Error("Client not found");
    }
  }

  const session = await mongoose.startSession();
  try {
    const updatedJob = await session.withTransaction(async () => {
      const job = await Job.findOne(jobAccessFilter(access, id)).session(session);
      if (!job) throw new Error("Job not found");

      const contentChanged = hasJDContentChange(job, validatedData);
      if (contentChanged) {
        await ensureCurrentJobVersion(job, access.userId, session);
      }

      job.set(validatedData);
      if (contentChanged) job.currentJDVersion += 1;
      const savedJob = await job.save({ session });

      if (contentChanged) {
        await createJobVersion(savedJob, access.userId, undefined, session);
      }
      return savedJob;
    });
    if (!updatedJob) throw new Error("Job not found");
    return updatedJob;
  } finally {
    await session.endSession();
  }
};

export const getJobVersionHistory = async (
  id: string,
  access: JobAccessContext
): Promise<IJobVersion[]> => {
  validateJobId(id);
  const job = await Job.findOne(jobAccessFilter(access, id));
  if (!job) throw new Error("Job not found");

  await ensureCurrentJobVersion(job, access.userId);
  return JobVersion.find({ job: job._id })
    .sort({ version: -1 })
    .select("-originalJDFile");
};

export const uploadOriginalJobDescription = async (
  id: string,
  file: Express.Multer.File,
  format: "pdf" | "doc" | "docx",
  access: JobAccessContext
): Promise<IJobVersion> => {
  validateJobId(id);
  const existingJob = await Job.findOne(jobAccessFilter(access, id));
  if (!existingJob) throw new Error("Job not found");

  const fileName =
    file.originalname
      .split(/[\\/]/)
      .pop()
      ?.replace(/[\u0000-\u001f\u007f]/g, "")
      .slice(0, 255) || `job-description.${format}`;
  const session = await mongoose.startSession();
  let uploadedPublicId: string | undefined;

  try {
    const uploadedFile = await uploadJobDescriptionToCloudinary(
      file.buffer,
      fileName,
      format
    );
    uploadedPublicId = uploadedFile.public_id;
    if (
      uploadedFile.bytes !== file.size ||
      !uploadedFile.public_id.startsWith("adp-softech/job-descriptions/")
    ) {
      throw Object.assign(
        new Error("Job description storage returned invalid metadata"),
        { statusCode: 502 }
      );
    }
    const fileMetadata: OriginalJDFileMetadata = {
      storageKey: uploadedFile.public_id,
      fileName,
      mimeType: file.mimetype,
      fileSize: uploadedFile.bytes,
      format,
    };

    const createdVersion = await session.withTransaction(async () => {
      const job = await Job.findOne(jobAccessFilter(access, id)).session(session);
      if (!job) throw new Error("Job not found");

      await ensureCurrentJobVersion(job, access.userId, session);
      job.currentJDVersion += 1;
      job.originalJDFile = uploadedFile.public_id;
      await job.save({ session });

      return createJobVersion(
        job,
        access.userId,
        fileMetadata,
        session
      );
    });
    if (!createdVersion) throw new Error("Job description version was not saved");
    return createdVersion;
  } catch (error: unknown) {
    if (uploadedPublicId) {
      try {
        await cloudinary.uploader.destroy(uploadedPublicId, {
          resource_type: "raw",
          type: "private",
        });
      } catch {
        console.error("Cloudinary job description cleanup failed.");
      }
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

export const getOriginalJobDescriptionDownload = async (
  id: string,
  versionNumber: number,
  access: JobAccessContext
): Promise<{ url: string; expiresAt: number; version: number }> => {
  validateJobId(id);
  if (!Number.isInteger(versionNumber) || versionNumber < 1) {
    throw new Error("Invalid job description version");
  }

  const job = await Job.findOne(jobAccessFilter(access, id)).select("_id");
  if (!job) throw new Error("Job not found");

  const version = await JobVersion.findOne({
    job: job._id,
    version: versionNumber,
  }).select("+originalJDFile");
  if (!version) throw new Error("Job version not found");
  if (
    !version.originalJDFile ||
    !/^adp-softech\/job-descriptions\/[A-Za-z0-9._-]+$/.test(
      version.originalJDFile
    ) ||
    !version.originalJDFormat
  ) {
    throw new Error("Original job description file not found");
  }

  const expiresAt = Math.floor(Date.now() / 1000) + 300;
  return {
    url: generateJobDescriptionDownloadUrl(
      version.originalJDFile,
      version.originalJDFormat,
      expiresAt
    ),
    expiresAt,
    version: version.version,
  };
};

// Update Job Status
export const updateJobStatus = async (
  id: string,
  status: string,
  access: JobAccessContext
) => {
  validateJobId(id);

  const job = await Job.findOneAndUpdate(
    jobAccessFilter(access, id),
    { status },
    { new: true, runValidators: true }
  );

  if (!job) {
    throw new Error("Job not found");
  }

  return job;
};

// Publish / Unpublish Job
export const updateJobPublication = async (
  id: string,
  isPublished: boolean,
  access: JobAccessContext
) => {
  validateJobId(id);

  // When publishing, automatically set status to "active" if it's currently "draft"
  const updateData: any = { isPublished };
  
  if (isPublished) {
    const existingJob = await Job.findOne(jobAccessFilter(access, id));
    if (existingJob?.status === "draft") {
      updateData.status = "active";
    }
  }

  const job = await Job.findOneAndUpdate(
    jobAccessFilter(access, id),
    updateData,
    { new: true, runValidators: true }
  );

  if (!job) {
    throw new Error("Job not found");
  }

  return job;
};

// Delete Job
export const deleteJob = async (
  id: string,
  access: JobAccessContext
) => {
  validateJobId(id);

  const job = await Job.findOneAndDelete(jobAccessFilter(access, id));

  if (!job) {
    throw new Error("Job not found");
  }

  return job;
};
