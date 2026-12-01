
import type { NextFunction, Response } from "express";
import type { AuthRequest } from "../middleware/auth.middleware";
import { getReportsData } from "../services/reports.service";
import { getReportExportRows } from "../services/reportsExport.service";
import type { ReportsFilters } from "../validators/reports.validator";
import { createAuditLog } from "../services/auditLog.service";
import ExcelJS from "exceljs";

const queryString = (value: unknown): string | undefined =>
  typeof value === "string" ? value : undefined;

const getFilters = (req: AuthRequest): ReportsFilters => ({
  startDate: queryString(req.query.startDate),
  endDate: queryString(req.query.endDate),
  recruiterId: queryString(req.query.recruiterId),
  clientId: queryString(req.query.clientId),
  jobId: queryString(req.query.jobId),
  type: queryString(req.query.type) as
    | "summary"
    | "applications"
    | "candidates"
    | undefined,
  format: queryString(req.query.format) as "csv" | "xlsx" | undefined,
  page: Number(req.query.page ?? 1),
  limit: Number(req.query.limit ?? 1000),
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
  const rawText = String(value ?? "");
  const text = /^[\t\r=+\-@]/.test(rawText) ? `'${rawText}` : rawText;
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
    const filters = getFilters(req);
    const exportType = filters.type ?? "summary";
    if (exportType !== "summary") {
      const exportRows = await getReportExportRows(
        filters,
        req.user,
        exportType
      );
      const columns =
        exportType === "applications"
          ? [
              "applicationId",
              "candidateId",
              "candidateName",
              "email",
              "mobileNumber",
              "currentLocation",
              "totalExperience",
              "relevantExperience",
              "primarySkills",
              "jobId",
              "jobTitle",
              "clientName",
              "recruiterId",
              "status",
              "appliedAt",
              "resumeFileName",
              "resumeVersion",
            ]
          : [
              "candidateId",
              "fullName",
              "email",
              "mobileNumber",
              "currentLocation",
              "totalExperience",
              "relevantExperience",
              "primarySkills",
              "applicationCount",
              "latestApplicationId",
              "latestApplicationStatus",
              "latestAppliedAt",
              "jobId",
              "jobTitle",
              "clientName",
              "resumeFileName",
              "resumeVersion",
            ];
      const rows = [
        columns,
        ...exportRows.map((row) =>
          columns.map((column) => String(row[column] ?? ""))
        ),
      ];
      await createAuditLog({
        user: req.user.userId,
        action: "DOWNLOAD",
        module: "REPORTS",
        description: `${exportType} report exported`,
        ipAddress: req.ip,
        userAgent: req.get("user-agent"),
        metadata: {
          ...filters,
          exportType,
          recordCount: exportRows.length,
        },
      });

      if (filters.format === "xlsx") {
        const workbook = new ExcelJS.Workbook();
        const worksheet = workbook.addWorksheet("Report");
        for (const row of rows) worksheet.addRow(row);
        const file = await workbook.xlsx.writeBuffer();
        res.setHeader(
          "Content-Type",
          "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
        );
        res.setHeader(
          "Content-Disposition",
          `attachment; filename="adp-${exportType}-report.xlsx"`
        );
        res.status(200).send(Buffer.from(file));
        return;
      }

      const csv = rows
        .map((row) => row.map(escapeCsv).join(","))
        .join("\n");
      res.setHeader("Content-Type", "text/csv; charset=utf-8");
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="adp-${exportType}-report.csv"`
      );
      res.status(200).send("\uFEFF" + csv);
      return;
    }

    const reports = await getReportsData(filters, req.user);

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

    await createAuditLog({
      user: req.user.userId,
      action: "DOWNLOAD",
      module: "REPORTS",
      description: "Application reports exported as CSV",
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
      metadata: getFilters(req),
    });

    if (req.query.format === "xlsx") {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("Reports");
      for (const row of rows) worksheet.addRow(row);

      const file = await workbook.xlsx.writeBuffer();
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader(
        "Content-Disposition",
        'attachment; filename="adp-reports.xlsx"'
      );
      res.status(200).send(Buffer.from(file));
      return;
    }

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
