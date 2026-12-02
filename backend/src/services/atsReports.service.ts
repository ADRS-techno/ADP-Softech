import mongoose, {
  type FilterQuery,
  type PipelineStage,
  type Types,
} from "mongoose";
import type { ATSScoreBandKey } from "../ats/config";
import {
  getScoreBandLabel,
} from "../ats/config";
import ATSAnalysis from "../models/ATSAnalysis";
import Application from "../models/Application";
import Candidate from "../models/Candidate";
import Job, { type IJob } from "../models/Job";
import User from "../models/User";
import type { ApplicationAccessContext } from "./applicationAccess.service";
import { getAccessibleJobIds } from "./applicationAccess.service";
import { getATSConfiguration } from "./ats.service";

export interface ATSReportFilters {
  page: number;
  limit: number;
  startDate?: string;
  endDate?: string;
  recruiterId?: string;
  clientId?: string;
  jobId?: string;
}

interface ATSReportScope {
  jobs: Array<{
    _id: Types.ObjectId;
    jobId: string;
    jobTitle: string;
    recruiterOwner?: Types.ObjectId;
    client: Types.ObjectId;
  }>;
  jobIds: Types.ObjectId[];
}

const errorWithStatus = (message: string, statusCode: number) =>
  Object.assign(new Error(message), { statusCode });

const getScope = async (
  filters: ATSReportFilters,
  access: ApplicationAccessContext
): Promise<ATSReportScope> => {
  if (
    access.role === "recruiter" &&
    filters.recruiterId &&
    filters.recruiterId !== access.userId
  ) {
    throw errorWithStatus(
      "You do not have permission to view this recruiter report",
      403
    );
  }

  const accessibleJobIds = await getAccessibleJobIds(access);
  const conditions: FilterQuery<IJob>[] = [];
  if (accessibleJobIds !== null) {
    conditions.push({ _id: { $in: accessibleJobIds } });
  }
  if (filters.jobId) conditions.push({ _id: filters.jobId });
  if (filters.clientId) conditions.push({ client: filters.clientId });
  if (filters.recruiterId) {
    conditions.push({ recruiterOwner: filters.recruiterId });
  }
  const query: FilterQuery<IJob> =
    conditions.length === 0
      ? {}
      : conditions.length === 1
        ? conditions[0]
        : { $and: conditions };
  const jobs = await Job.find(query)
    .select("_id jobId jobTitle recruiterOwner client")
    .lean();

  return {
    jobs,
    jobIds: jobs.map((job) => job._id),
  };
};

const dateMatch = (
  filters: ATSReportFilters
): { $gte?: Date; $lt?: Date } | undefined => {
  const appliedAt: { $gte?: Date; $lt?: Date } = {};
  if (filters.startDate) {
    appliedAt.$gte = new Date(`${filters.startDate}T00:00:00.000Z`);
  }
  if (filters.endDate) {
    appliedAt.$lt = new Date(
      new Date(`${filters.endDate}T00:00:00.000Z`).getTime() +
        24 * 60 * 60 * 1000
    );
  }
  return Object.keys(appliedAt).length ? appliedAt : undefined;
};

const latestMatchStage = (
  jobIds: Types.ObjectId[],
  filters: ATSReportFilters
): PipelineStage.Match => {
  const match: Record<string, unknown> = {
    job: { $in: jobIds },
    processingStatus: "completed",
  };
  return { $match: match };
};

const latestPerApplicationStages = (
  jobIds: Types.ObjectId[],
  filters: ATSReportFilters
): PipelineStage[] => [
  latestMatchStage(jobIds, filters),
  { $sort: { createdAt: -1 } },
  {
    $group: {
      _id: "$application",
      analysis: { $first: "$$ROOT" },
    },
  },
  { $replaceRoot: { newRoot: "$analysis" } },
  ...(dateMatch(filters)
    ? [
        {
          $lookup: {
            from: Application.collection.name,
            localField: "application",
            foreignField: "_id",
            as: "applicationRecord",
          },
        },
        { $unwind: "$applicationRecord" },
        {
          $match: {
            "applicationRecord.appliedAt": dateMatch(filters),
          },
        },
        { $unset: "applicationRecord" },
      ]
    : []),
];

const countByBandStages = (
  strongMin: number,
  goodMin: number,
  moderateMin: number
): PipelineStage[] => [
  {
    $group: {
      _id: null,
      total: { $sum: 1 },
      averageScore: { $avg: "$overallScore" },
      strongMatch: {
        $sum: {
          $cond: [{ $gte: ["$overallScore", strongMin] }, 1, 0],
        },
      },
      goodMatch: {
        $sum: {
          $cond: [
            {
              $and: [
                { $gte: ["$overallScore", goodMin] },
                { $lt: ["$overallScore", strongMin] },
              ],
            },
            1,
            0,
          ],
        },
      },
      moderateMatch: {
        $sum: {
          $cond: [
            {
              $and: [
                { $gte: ["$overallScore", moderateMin] },
                { $lt: ["$overallScore", goodMin] },
              ],
            },
            1,
            0,
          ],
        },
      },
      lowMatch: {
        $sum: {
          $cond: [{ $lt: ["$overallScore", moderateMin] }, 1, 0],
        },
      },
    },
  },
];

export const getATSScoreDistributionReport = async (
  filters: ATSReportFilters,
  access: ApplicationAccessContext
) => {
  const [{ jobIds }, configuration] = await Promise.all([
    getScope(filters, access),
    getATSConfiguration(),
  ]);
  const [result] = jobIds.length
    ? await ATSAnalysis.aggregate<{
        total: number;
        averageScore: number | null;
        strongMatch: number;
        goodMatch: number;
        moderateMatch: number;
        lowMatch: number;
      }>([
        ...latestPerApplicationStages(jobIds, filters),
        ...countByBandStages(
          configuration.scoreBands.strongMatchMin,
          configuration.scoreBands.goodMatchMin,
          configuration.scoreBands.moderateMatchMin
        ),
      ])
    : [];

  return {
    total: result?.total ?? 0,
    averageScore:
      result?.averageScore == null
        ? null
        : Math.round(result.averageScore * 100) / 100,
    strongMatch: result?.strongMatch ?? 0,
    goodMatch: result?.goodMatch ?? 0,
    moderateMatch: result?.moderateMatch ?? 0,
    lowMatch: result?.lowMatch ?? 0,
    scoreBands: configuration.scoreBands,
  };
};

export const getATSJobMatchReport = async (
  filters: ATSReportFilters,
  access: ApplicationAccessContext
) => {
  const [{ jobs, jobIds }, configuration] = await Promise.all([
    getScope(filters, access),
    getATSConfiguration(),
  ]);
  const grouped = jobIds.length
    ? await ATSAnalysis.aggregate<{
        _id: Types.ObjectId;
        applications: number;
        averageScore: number;
        strongMatch: number;
        goodMatch: number;
        moderateMatch: number;
        lowMatch: number;
      }>([
        ...latestPerApplicationStages(jobIds, filters),
        {
          $group: {
            _id: "$job",
            applications: { $sum: 1 },
            averageScore: { $avg: "$overallScore" },
            strongMatch: {
              $sum: {
                $cond: [
                  {
                    $gte: [
                      "$overallScore",
                      configuration.scoreBands.strongMatchMin,
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            goodMatch: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      {
                        $gte: [
                          "$overallScore",
                          configuration.scoreBands.goodMatchMin,
                        ],
                      },
                      {
                        $lt: [
                          "$overallScore",
                          configuration.scoreBands.strongMatchMin,
                        ],
                      },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            moderateMatch: {
              $sum: {
                $cond: [
                  {
                    $and: [
                      {
                        $gte: [
                          "$overallScore",
                          configuration.scoreBands.moderateMatchMin,
                        ],
                      },
                      {
                        $lt: [
                          "$overallScore",
                          configuration.scoreBands.goodMatchMin,
                        ],
                      },
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
            lowMatch: {
              $sum: {
                $cond: [
                  {
                    $lt: [
                      "$overallScore",
                      configuration.scoreBands.moderateMatchMin,
                    ],
                  },
                  1,
                  0,
                ],
              },
            },
          },
        },
        { $sort: { applications: -1, _id: 1 } },
      ])
    : [];

  const groupedByJob = new Map(
    grouped.map((item) => [item._id.toString(), item])
  );
  const rows = jobs.map((job) => {
    const data = groupedByJob.get(job._id.toString());
    return {
      jobId: job.jobId,
      jobTitle: job.jobTitle,
      job: job._id.toString(),
      applications: data?.applications ?? 0,
      averageScore: Math.round((data?.averageScore ?? 0) * 100) / 100,
      strongMatch: data?.strongMatch ?? 0,
      goodMatch: data?.goodMatch ?? 0,
      moderateMatch: data?.moderateMatch ?? 0,
      lowMatch: data?.lowMatch ?? 0,
    };
  });
  const start = (filters.page - 1) * filters.limit;

  return {
    rows: rows.slice(start, start + filters.limit),
    pagination: {
      total: rows.length,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.ceil(rows.length / filters.limit),
    },
    scoreBands: configuration.scoreBands,
  };
};

const getSkillSummary = async (
  jobIds: Types.ObjectId[],
  filters: ATSReportFilters,
  field: "matchedSkills" | "partialSkillMatches" | "missingSkills"
): Promise<{ rows: Array<{ skill: string; applicationCount: number }>; total: number }> => {
  if (!jobIds.length) return { rows: [], total: 0 };
  const fieldPath =
    field === "missingSkills" ? "$missingSkills" : `$${field}.requirement`;
  const [result] = await ATSAnalysis.aggregate<{
    rows: Array<{ skill: string; applicationCount: number }>;
    total: Array<{ count: number }>;
  }>([
    ...latestPerApplicationStages(jobIds, filters),
    { $unwind: fieldPath },
    {
      $group: {
        _id: fieldPath,
        applications: { $addToSet: "$application" },
      },
    },
    {
      $project: {
        _id: 0,
        skill: "$_id",
        applicationCount: { $size: "$applications" },
      },
    },
    {
      $facet: {
        rows: [
          { $sort: { applicationCount: -1, skill: 1 } },
          { $skip: (filters.page - 1) * filters.limit },
          { $limit: filters.limit },
        ],
        total: [{ $count: "count" }],
      },
    },
  ]);
  return {
    rows: result?.rows ?? [],
    total: result?.total[0]?.count ?? 0,
  };
};

export const getATSSkillsReport = async (
  filters: ATSReportFilters,
  access: ApplicationAccessContext
) => {
  const { jobIds } = await getScope(filters, access);
  const [matched, partial, missing] = await Promise.all([
    getSkillSummary(jobIds, filters, "matchedSkills"),
    getSkillSummary(jobIds, filters, "partialSkillMatches"),
    getSkillSummary(jobIds, filters, "missingSkills"),
  ]);
  return {
    matchedSkills: matched.rows,
    partialSkills: partial.rows,
    missingSkills: missing.rows,
    pagination: {
      page: filters.page,
      limit: filters.limit,
      matchedSkillsTotal: matched.total,
      partialSkillsTotal: partial.total,
      missingSkillsTotal: missing.total,
    },
  };
};

export const getATSRecruiterSummaryReport = async (
  filters: ATSReportFilters,
  access: ApplicationAccessContext
) => {
  const [{ jobs, jobIds }, configuration] = await Promise.all([
    getScope(filters, access),
    getATSConfiguration(),
  ]);
  const grouped = jobIds.length
    ? await ATSAnalysis.aggregate<{
        _id: Types.ObjectId;
        applications: number;
        averageScore: number;
      }>([
        ...latestPerApplicationStages(jobIds, filters),
        {
          $group: {
            _id: "$job",
            applications: { $sum: 1 },
            averageScore: { $avg: "$overallScore" },
          },
        },
      ])
    : [];
  const groupedByJob = new Map(
    grouped.map((item) => [item._id.toString(), item])
  );
  const recruiterStats = new Map<
    string,
    {
      recruiterId: string;
      recruiterName: string;
      jobs: number;
      applications: number;
      totalScore: number;
      scoreCount: number;
    }
  >();

  for (const job of jobs) {
    const recruiterId = job.recruiterOwner?.toString();
    if (!recruiterId) continue;
    const stats = recruiterStats.get(recruiterId) ?? {
      recruiterId,
      recruiterName: "",
      jobs: 0,
      applications: 0,
      totalScore: 0,
      scoreCount: 0,
    };
    const jobStats = groupedByJob.get(job._id.toString());
    stats.jobs += 1;
    stats.applications += jobStats?.applications ?? 0;
    if (jobStats?.averageScore !== undefined) {
      stats.totalScore += jobStats.averageScore * jobStats.applications;
      stats.scoreCount += jobStats.applications;
    }
    recruiterStats.set(recruiterId, stats);
  }

  const recruiterIds = [...recruiterStats.keys()];
  const recruiters = await User.find({
    _id: { $in: recruiterIds },
    role: "recruiter",
  }).select("_id name");
  const nameById = new Map(
    recruiters.map((recruiter) => [
      recruiter._id.toString(),
      recruiter.name,
    ])
  );
  const rows = [...recruiterStats.values()]
    .map((stats) => ({
      recruiterId: stats.recruiterId,
      recruiterName: nameById.get(stats.recruiterId) ?? "Unknown Recruiter",
      jobs: stats.jobs,
      applications: stats.applications,
      averageScore:
        stats.scoreCount > 0
          ? Math.round((stats.totalScore / stats.scoreCount) * 100) / 100
          : 0,
    }))
    .sort((left, right) => right.applications - left.applications);
  const start = (filters.page - 1) * filters.limit;

  return {
    rows: rows.slice(start, start + filters.limit),
    pagination: {
      total: rows.length,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.ceil(rows.length / filters.limit),
    },
    scoreBands: configuration.scoreBands,
  };
};

export const getATSCandidateDetailReport = async (
  candidateId: string,
  filters: ATSReportFilters,
  access: ApplicationAccessContext
) => {
  if (!mongoose.Types.ObjectId.isValid(candidateId)) {
    throw errorWithStatus("Invalid candidate ID", 400);
  }
  const { jobIds } = await getScope(filters, access);
  const accessibleIds = jobIds;
  const stages = latestPerApplicationStages(accessibleIds, filters);
  const [total, scopedAnalyses] = accessibleIds.length
    ? await Promise.all([
        ATSAnalysis.aggregate<{ total: number }>([
          ...stages,
          { $match: { candidate: new mongoose.Types.ObjectId(candidateId) } },
          { $count: "total" },
        ]),
        ATSAnalysis.aggregate<{ _id: Types.ObjectId }>([
        ...stages,
        { $match: { candidate: new mongoose.Types.ObjectId(candidateId) } },
        { $sort: { createdAt: -1 } },
        { $project: { _id: 1 } },
        { $skip: (filters.page - 1) * filters.limit },
        { $limit: filters.limit },
        ]),
      ])
    : [[], []];
  if (!total[0]?.total) {
    throw errorWithStatus("Candidate ATS report not found", 404);
  }

  const analysisIds = scopedAnalyses.map((analysis) => analysis._id);
  const [candidate, analyses] = await Promise.all([
    Candidate.findById(candidateId).select("fullName email"),
    ATSAnalysis.find({ _id: { $in: analysisIds } })
      .populate("job", "jobId jobTitle")
      .populate("application", "applicationId appliedAt")
      .sort({ createdAt: -1 }),
  ]);

  return {
    candidate,
    analyses,
    pagination: {
      total: total[0]?.total ?? analyses.length,
      page: filters.page,
      limit: filters.limit,
      totalPages: Math.ceil((total[0]?.total ?? analyses.length) / filters.limit),
    },
  };
};

export const getATSReportRowsForExport = async (
  type: "distribution" | "jobs" | "skills" | "recruiters" | "candidate",
  filters: ATSReportFilters,
  access: ApplicationAccessContext,
  candidateId?: string
): Promise<Array<Record<string, unknown>>> => {
  if (type === "distribution") {
    const distribution = await getATSScoreDistributionReport(filters, access);
    return Object.entries(distribution)
      .filter(([key]) => key !== "scoreBands")
      .map(([metric, count]) => ({ metric, count }));
  }
  if (type === "jobs") {
    return (await getATSJobMatchReport(filters, access)).rows;
  }
  if (type === "skills") {
    const report = await getATSSkillsReport(filters, access);
    return [
      ...report.matchedSkills.map((row) => ({ type: "matched", ...row })),
      ...report.partialSkills.map((row) => ({ type: "partial", ...row })),
      ...report.missingSkills.map((row) => ({ type: "missing", ...row })),
    ];
  }
  if (type === "recruiters") {
    return (await getATSRecruiterSummaryReport(filters, access)).rows;
  }
  if (!candidateId) {
    throw errorWithStatus("Candidate ID is required for candidate export", 400);
  }
  const report = await getATSCandidateDetailReport(
    candidateId,
    filters,
    access
  );
  const candidate = report.candidate;
  return report.analyses.map((analysis) => ({
    candidate: candidate?.fullName ?? "",
    email: candidate?.email ?? "",
    job: (analysis.job as unknown as { jobTitle?: string })?.jobTitle ?? "",
    score: analysis.overallScore ?? "",
    band: analysis.scoreBand
      ? getScoreBandLabel(analysis.scoreBand as ATSScoreBandKey)
      : "",
    mandatoryRequirementsPassed: analysis.mandatoryRequirements.passed,
    summary: analysis.automatedSummary ?? "",
  }));
};
