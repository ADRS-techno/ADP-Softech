
import type { NextFunction, Response } from "express";
import type { AuthRequest } from "../middleware/auth.middleware";
import { getReportsData } from "../services/reports.service";
import type { ReportsFilters } from "../validators/reports.validator";

const queryString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const getFilters = (req: AuthRequest): ReportsFilters => ({
  startDate: queryString(req.query.startDate),
  endDate: queryString(req.query.endDate),
  recruiterId: queryString(req.query.recruiterId),
  clientId: queryString(req.query.clientId),
  jobId: queryString(req.query.jobId),
});

export const getReportsController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      message: "Unauthorized access",
    });
    return;
  }

  try {
    const reports = await getReportsData(getFilters(req), req.user);

    res.status(200).json({
      success: true,
      message: "Reports fetched successfully",
      reports,
    });
  } catch (error: unknown) {
    next(error);
  }
};

// CSV cell formatting
const escapeCsv = (value: unknown): string => {
  const text = String(value ?? "");
  return `"${text.replace(/"/g, '""')}"`;
};

export const exportReportsController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!req.user) {
    res.status(401).json({
      success: false,
      message: "Unauthorized access",
    });
    return;
  }

  try {
    const reports = await getReportsData(getFilters(req), req.user);

    const rows: string[][] = [];

    // Dashboard Metrics
    rows.push(["Dashboard Metrics"]);
    rows.push(["Metric", "Value"]);

    rows.push([
      "Total Applications",
      String(reports.dashboardMetrics.totalApplications),
    ]);
    rows.push([
      "Total Candidates",
      String(reports.dashboardMetrics.totalCandidates),
    ]);
    rows.push(["Total Jobs", String(reports.dashboardMetrics.totalJobs)]);
    rows.push(["Active Jobs", String(reports.dashboardMetrics.activeJobs)]);

    rows.push([""]);
    rows.push(["Application Status", "Count"]);

    for (const [status, count] of Object.entries(
      reports.dashboardMetrics.statusCounts
    )) {
      rows.push([status, String(count)]);
    }

    // JD-wise Report
    rows.push([""]);
    rows.push(["JD-wise Report"]);
    rows.push(["Job ID", "Job Title", "Total Applications", ...Object.keys(
      reports.jdWiseReport[0]?.statusCounts ?? {}
    )]);

    for (const job of reports.jdWiseReport) {
      rows.push([
        job.jobId,
        job.jobTitle,
        String(job.totalApplications),
        ...Object.values(job.statusCounts).map(String),
      ]);
    }

    // Recruiter Report
    rows.push([""]);
    rows.push(["Recruiter Report"]);
    rows.push([
      "Recruiter Name",
      "Total Jobs",
      "Total Applications",
      "Selected",
      "Rejected",
    ]);

    for (const recruiter of reports.recruiterReport) {
      rows.push([
        recruiter.recruiterName,
        String(recruiter.totalJobs),
        String(recruiter.totalApplications),
        String(recruiter.selected),
        String(recruiter.rejected),
      ]);
    }

    const csv = rows.map((row) => row.map(escapeCsv).join(",")).join("\n");

    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      'attachment; filename="adp-reports.csv"'
    );

    res.status(200).send("\uFEFF" + csv);
  } catch (error: unknown) {
    next(error);
  }
};
