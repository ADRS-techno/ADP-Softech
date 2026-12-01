import mongoose, {
  type FilterQuery,
  type PipelineStage,
  type Types,
} from "mongoose";

import Application, { type IApplication } from "../models/Application";
import Candidate from "../models/Candidate";
import Job, { type IJob } from "../models/Job";
import User from "../models/User";
import type { ApplicationAccessContext } from "./applicationAccess.service";
import { getAccessibleJobIds } from "./applicationAccess.service";
import type { ReportsFilters } from "../validators/reports.validator";
import { APPLICATION_STATUSES } from "../constants/applicationStatus";

export interface ReportsData {
  dashboardMetrics: {
    totalApplications: number;
    totalCandidates: number;
    totalJobs: number;
    activeJobs: number;
    statusCounts: Record<string, number>;
  };
  jdWiseReport: Array<{
    jobId: string;
    jobTitle: string;
    totalApplications: number;
    statusCounts: Record<string, number>;
  }>;
  recruiterReport: Array<{
    recruiterId: string;
    recruiterName: string;
    totalJobs: number;
    totalApplications: number;
    selected: number;
    rejected: number;
  }>;
}

// Create fresh status counts with zero values
const createEmptyStatusCounts = (): Record<string, number> => {
  return Object.fromEntries(
    APPLICATION_STATUSES.map((status) => [status, 0])
  );
};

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
    conditions.push({
      _id: new mongoose.Types.ObjectId(filters.jobId),
    });
  }

  if (conditions.length === 0) return {};

  return conditions.length === 1 ? conditions[0] : { $and: conditions };
};

export const getReportsData = async (
  filters: ReportsFilters,
  access: ApplicationAccessContext
): Promise<ReportsData> => {
  if (
    access.role === "recruiter" &&
    filters.recruiterId &&
    filters.recruiterId.toLowerCase() !== access.userId.toLowerCase()
  ) {
    throw Object.assign(
      new Error("You do not have permission to view this recruiter report"),
      { statusCode: 403 }
    );
  }

  const accessibleJobIds = await getAccessibleJobIds(access);
  const jobMatch = getJobMatch(accessibleJobIds, filters);

  const jobs = await Job.find(jobMatch)
    .select("_id jobId jobTitle recruiterOwner status")
    .lean();

  const scopedJobIds = jobs.map((job) => job._id);

  const applicationMatch: FilterQuery<IApplication> = {
    job: { $in: scopedJobIds },
  };

  const appliedAt: { $gte?: Date; $lt?: Date } = {};

  if (filters.startDate) {
    appliedAt.$gte = new Date(
      `${filters.startDate}T00:00:00.000Z`
    );
  }

  if (filters.endDate) {
    appliedAt.$lt = new Date(
      new Date(`${filters.endDate}T00:00:00.000Z`).getTime() +
        24 * 60 * 60 * 1000
    );
  }

  if (Object.keys(appliedAt).length > 0) {
    applicationMatch.appliedAt = appliedAt;
  }

  const applicationPipeline: PipelineStage[] = [
    { $match: applicationMatch },
    {
      $facet: {
        dashboardMetrics: [
          {
            $group: {
              _id: null,
              totalApplications: { $sum: 1 },
              totalCandidates: { $addToSet: "$candidate" },
              statusCounts: {
                $push: "$status",
              },
            },
          },
          {
            $project: {
              _id: 0,
              totalApplications: 1,
              totalCandidates: { $size: "$totalCandidates" },
              statusCounts: 1,
            },
          },
        ],
        jdWiseReport: [
          {
            $group: {
              _id: {
                job: "$job",
                status: "$status",
              },
              count: { $sum: 1 },
            },
          },
          {
            $sort: {
              "_id.job": 1,
              "_id.status": 1,
            },
          },
        ],
      },
    },
  ];

  const [aggregation] = await Application.aggregate(applicationPipeline);

  const metrics = aggregation?.dashboardMetrics?.[0];

  // Dashboard status counts
  const statusCounts: Record<string, number> = {};

  for (const status of APPLICATION_STATUSES) {
    statusCounts[status] = 0;
  }

  for (const status of metrics?.statusCounts ?? []) {
    statusCounts[status] = (statusCounts[status] ?? 0) + 1;
  }

  const totalApplications = metrics?.totalApplications ?? 0;
  const totalCandidates = metrics?.totalCandidates ?? 0;

  // JD-wise application counts
  const jdCounts = new Map<
    string,
    { total: number; statuses: Record<string, number> }
  >();

  for (const item of aggregation?.jdWiseReport ?? []) {
    const jobId = item._id.job.toString();

    if (!jdCounts.has(jobId)) {
      jdCounts.set(jobId, {
        total: 0,
        // Important: start every job's status count from zero
        statuses: createEmptyStatusCounts(),
      });
    }

    const report = jdCounts.get(jobId)!;

    report.total += item.count;

    report.statuses[item._id.status] =
      (report.statuses[item._id.status] ?? 0) + item.count;
  }

  const jdWiseReport = jobs.map((job) => {
    const report = jdCounts.get(job._id.toString());

    return {
      jobId: job.jobId,
      jobTitle: job.jobTitle,
      totalApplications: report?.total ?? 0,
      statusCounts: report?.statuses ?? createEmptyStatusCounts(),
    };
  });

  // Recruiter report
  const recruiterIds = [
    ...new Set(
      jobs
        .map((job) => job.recruiterOwner?.toString())
        .filter((id): id is string => Boolean(id))
    ),
  ];

  const recruiters = await User.find({
    _id: { $in: recruiterIds },
    role: "recruiter",
  }).select("_id name");

  const recruiterMap = new Map(
    recruiters.map((recruiter) => [
      recruiter._id.toString(),
      recruiter.name,
    ])
  );

  const recruiterReport = jobs.reduce<
    ReportsData["recruiterReport"]
  >((result, job) => {
    const recruiterId = job.recruiterOwner?.toString();

    if (!recruiterId) return result;

    let report = result.find(
      (item) => item.recruiterId === recruiterId
    );

    if (!report) {
      report = {
        recruiterId,
        recruiterName:
          recruiterMap.get(recruiterId) ?? "Unknown Recruiter",
        totalJobs: 0,
        totalApplications: 0,
        selected: 0,
        rejected: 0,
      };

      result.push(report);
    }

    report.totalJobs += 1;

    const jobReport = jdCounts.get(job._id.toString());

    report.totalApplications += jobReport?.total ?? 0;
    report.selected += jobReport?.statuses.selected ?? 0;
    report.rejected += jobReport?.statuses.rejected ?? 0;

    return result;
  }, []);

  const totalJobs = jobs.length;
  const activeJobs = jobs.filter(
    (job) => job.status === "active"
  ).length;

  return {
    dashboardMetrics: {
      totalApplications,
      totalCandidates,
      totalJobs,
      activeJobs,
      statusCounts,
    },
    jdWiseReport,
    recruiterReport,
  };
};

