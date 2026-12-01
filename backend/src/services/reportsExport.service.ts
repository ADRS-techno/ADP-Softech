import mongoose, { type FilterQuery, type Types } from "mongoose";
import Application, { type IApplication } from "../models/Application";
import Candidate from "../models/Candidate";
import Client from "../models/Client";
import Job, { type IJob } from "../models/Job";
import Resume from "../models/Resume";
import type { ApplicationAccessContext } from "./applicationAccess.service";
import { getAccessibleJobIds } from "./applicationAccess.service";
import type { ReportsFilters } from "../validators/reports.validator";

export type ReportExportType = "applications" | "candidates";

const getJobMatch = (
  accessibleJobIds: Types.ObjectId[] | null,
  filters: ReportsFilters
): FilterQuery<IJob> => {
  const conditions: FilterQuery<IJob>[] = [];
  if (accessibleJobIds !== null) {
    conditions.push({ _id: { $in: accessibleJobIds } });
  }
  if (filters.recruiterId) {
    conditions.push({
      recruiterOwner: new mongoose.Types.ObjectId(filters.recruiterId),
    });
  }
  if (filters.clientId) {
    conditions.push({
      client: new mongoose.Types.ObjectId(filters.clientId),
    });
  }
  if (filters.jobId) {
    conditions.push({ _id: new mongoose.Types.ObjectId(filters.jobId) });
  }
  if (conditions.length === 0) return {};
  return conditions.length === 1 ? conditions[0] : { $and: conditions };
};

const getApplicationDateFilter = (
  filters: ReportsFilters
): { $gte?: Date; $lt?: Date } | undefined => {
  const range: { $gte?: Date; $lt?: Date } = {};
  if (filters.startDate) {
    range.$gte = new Date(`${filters.startDate}T00:00:00.000Z`);
  }
  if (filters.endDate) {
    range.$lt = new Date(
      new Date(`${filters.endDate}T00:00:00.000Z`).getTime() +
        24 * 60 * 60 * 1000
    );
  }
  return Object.keys(range).length ? range : undefined;
};

export const getReportExportRows = async (
  filters: ReportsFilters,
  access: ApplicationAccessContext,
  type: ReportExportType
): Promise<Array<Record<string, unknown>>> => {
  if (
    access.role === "recruiter" &&
    filters.recruiterId &&
    filters.recruiterId.toLowerCase() !== access.userId.toLowerCase()
  ) {
    throw Object.assign(
      new Error("You do not have permission to export this recruiter report"),
      { statusCode: 403 }
    );
  }

  const accessibleJobIds = await getAccessibleJobIds(access);
  const jobs = await Job.find(getJobMatch(accessibleJobIds, filters))
    .select("_id jobId jobTitle client recruiterOwner")
    .lean();
  const jobMap = new Map(jobs.map((job) => [job._id.toString(), job]));
  const clients = await Client.find({
    _id: {
      $in: [
        ...new Set(
          jobs
            .map((job) => job.client?.toString())
            .filter((id): id is string => Boolean(id))
        ),
      ],
    },
  })
    .select("companyName")
    .lean();
  const clientMap = new Map(
    clients.map((client) => [client._id.toString(), client.companyName])
  );
  const applicationMatch: FilterQuery<IApplication> = {
    job: { $in: jobs.map((job) => job._id) },
  };
  const dateRange = getApplicationDateFilter(filters);
  if (dateRange) applicationMatch.appliedAt = dateRange;
  const page = filters.page ?? 1;
  const limit = filters.limit ?? 1000;
  const skip = (page - 1) * limit;

  if (type === "applications") {
    const applications = await Application.find(applicationMatch)
      .sort({ appliedAt: -1, _id: -1 })
      .skip(skip)
      .limit(limit);
    const candidateIds = [
      ...new Set(
        applications.map((application) => application.candidate.toString())
      ),
    ];
    const resumeIds = [
      ...new Set(
        applications
          .map((application) => application.resume?.toString())
          .filter((id): id is string => Boolean(id))
      ),
    ];
    const [candidates, resumes] = await Promise.all([
      Candidate.find({ _id: { $in: candidateIds } })
        .select(
          "fullName email mobileNumber currentLocation totalExperience relevantExperience primarySkills"
        )
        .lean(),
      Resume.find({ _id: { $in: resumeIds } })
        .select("originalFileName version")
        .lean(),
    ]);
    const candidateMap = new Map(
      candidates.map((candidate) => [candidate._id.toString(), candidate])
    );
    const resumeMap = new Map(
      resumes.map((resume) => [resume._id.toString(), resume])
    );

    return applications.map((application) => {
      const candidate = candidateMap.get(application.candidate.toString());
      const job = jobMap.get(application.job.toString());
      const resume = application.resume
        ? resumeMap.get(application.resume.toString())
        : undefined;
      return {
        applicationId: application.applicationId,
        candidateId: application.candidate.toString(),
        candidateName: candidate?.fullName ?? "",
        email: candidate?.email ?? "",
        mobileNumber: candidate?.mobileNumber ?? "",
        currentLocation: candidate?.currentLocation ?? "",
        totalExperience: candidate?.totalExperience ?? "",
        relevantExperience: candidate?.relevantExperience ?? "",
        primarySkills: candidate?.primarySkills?.join(", ") ?? "",
        jobId: job?.jobId ?? "",
        jobTitle: job?.jobTitle ?? "",
        clientName: job ? clientMap.get(job.client.toString()) ?? "" : "",
        recruiterId: job?.recruiterOwner?.toString() ?? "",
        status: application.status,
        appliedAt: application.appliedAt.toISOString(),
        resumeFileName: resume?.originalFileName ?? "",
        resumeVersion: application.resumeVersion ?? "",
      };
    });
  }

  const [aggregation] = await Application.aggregate<{
    rows: Array<{
      candidateId: Types.ObjectId;
      applicationCount: number;
      latestApplication: IApplication;
    }>;
  }>([
    { $match: applicationMatch },
    { $sort: { appliedAt: -1, _id: -1 } },
    {
      $group: {
        _id: "$candidate",
        applicationCount: { $sum: 1 },
        latestApplication: { $first: "$$ROOT" },
      },
    },
    {
      $facet: {
        rows: [
          { $sort: { "latestApplication.appliedAt": -1 } },
          { $skip: skip },
          { $limit: limit },
          {
            $project: {
              _id: 0,
              candidateId: "$_id",
              applicationCount: 1,
              latestApplication: 1,
            },
          },
        ],
      },
    },
  ]);
  const candidateRows = aggregation?.rows ?? [];
  const candidateIds = candidateRows.map((row) => row.candidateId);
  const resumeIds = candidateRows
    .map((row) => row.latestApplication.resume)
    .filter((id): id is Types.ObjectId => Boolean(id));
  const [candidates, resumes] = await Promise.all([
    Candidate.find({ _id: { $in: candidateIds } })
      .select(
        "fullName email mobileNumber currentLocation totalExperience relevantExperience primarySkills"
      )
      .lean(),
    Resume.find({ _id: { $in: resumeIds } })
      .select("originalFileName version")
      .lean(),
  ]);
  const candidateMap = new Map(
    candidates.map((candidate) => [candidate._id.toString(), candidate])
  );
  const resumeMap = new Map(
    resumes.map((resume) => [resume._id.toString(), resume])
  );

  return candidateRows.flatMap((row) => {
    const candidate = candidateMap.get(row.candidateId.toString());
    if (!candidate) return [];
    const job = jobMap.get(row.latestApplication.job.toString());
    const resume = row.latestApplication.resume
      ? resumeMap.get(row.latestApplication.resume.toString())
      : undefined;
    return [
      {
        candidateId: candidate._id.toString(),
        fullName: candidate.fullName,
        email: candidate.email,
        mobileNumber: candidate.mobileNumber,
        currentLocation: candidate.currentLocation ?? "",
        totalExperience: candidate.totalExperience ?? "",
        relevantExperience: candidate.relevantExperience ?? "",
        primarySkills: candidate.primarySkills?.join(", ") ?? "",
        applicationCount: row.applicationCount,
        latestApplicationId: row.latestApplication.applicationId,
        latestApplicationStatus: row.latestApplication.status,
        latestAppliedAt: row.latestApplication.appliedAt.toISOString(),
        jobId: job?.jobId ?? "",
        jobTitle: job?.jobTitle ?? "",
        clientName: job ? clientMap.get(job.client.toString()) ?? "" : "",
        resumeFileName: resume?.originalFileName ?? "",
        resumeVersion: row.latestApplication.resumeVersion ?? "",
      },
    ];
  });
};
