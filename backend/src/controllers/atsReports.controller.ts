import type { NextFunction, Response } from "express";
import type { AuthRequest } from "../middleware/auth.middleware";
import { createAuditLog } from "../services/auditLog.service";
import {
  getATSCandidateDetailReport,
  getATSJobMatchReport,
  getATSRecruiterSummaryReport,
  getATSReportRowsForExport,
  getATSScoreDistributionReport,
  getATSSkillsReport,
  type ATSReportFilters,
} from "../services/atsReports.service";
import type {
  ATSReportQuery,
  ATSExportQuery,
} from "../validators/ats.validator";
import ExcelJS from "exceljs";

const accessRequired = (req: AuthRequest, res: Response): boolean => {
  if (req.user) return true;
  res.status(401).json({
    success: false,
    message: "Unauthorized access",
  });
  return false;
};

const getFilters = (
  query: ATSReportQuery | ATSExportQuery,
  defaultLimit = 20
): ATSReportFilters => ({
  page: Number(query.page ?? 1),
  limit: Number(query.limit ?? defaultLimit),
  startDate: query.startDate,
  endDate: query.endDate,
  recruiterId: query.recruiterId,
  clientId: query.clientId,
  jobId: query.jobId,
});

const getQuery = (req: AuthRequest): ATSReportQuery =>
  req.query as unknown as ATSReportQuery;

export const getATSDistributionReportController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!accessRequired(req, res)) return;
  try {
    const report = await getATSScoreDistributionReport(
      getFilters(getQuery(req)),
      req.user!
    );
    res.status(200).json({
      success: true,
      message: "ATS score distribution fetched successfully",
      report,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const getATSJobsReportController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!accessRequired(req, res)) return;
  try {
    const report = await getATSJobMatchReport(
      getFilters(getQuery(req)),
      req.user!
    );
    res.status(200).json({
      success: true,
      message: "Job-wise ATS report fetched successfully",
      report,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const getATSSkillsReportController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!accessRequired(req, res)) return;
  try {
    const report = await getATSSkillsReport(
      getFilters(getQuery(req)),
      req.user!
    );
    res.status(200).json({
      success: true,
      message: "ATS matched and missing skills report fetched successfully",
      report,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const getATSRecruiterReportController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!accessRequired(req, res)) return;
  try {
    const report = await getATSRecruiterSummaryReport(
      getFilters(getQuery(req)),
      req.user!
    );
    res.status(200).json({
      success: true,
      message: "Recruiter-wise ATS report fetched successfully",
      report,
    });
  } catch (error: unknown) {
    next(error);
  }
};

export const getATSCandidateReportController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!accessRequired(req, res)) return;
  try {
    const report = await getATSCandidateDetailReport(
      String(req.params.candidateId),
      getFilters(getQuery(req)),
      req.user!
    );
    res.status(200).json({
      success: true,
      message: "Candidate ATS report fetched successfully",
      report,
    });
  } catch (error: unknown) {
    next(error);
  }
};

const escapeCsv = (value: unknown): string => {
  let text = String(value ?? "");
  if (/^[=+\-@\t\r]/.test(text)) text = `'${text}`;
  return `"${text.replace(/"/g, '""')}"`;
};

export const exportATSReportController = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction
): Promise<void> => {
  if (!accessRequired(req, res)) return;
  try {
    const query = req.query as unknown as ATSExportQuery;
    const filters = getFilters(query, 1000);
    const rows = await getATSReportRowsForExport(
      query.type,
      filters,
      req.user!,
      query.candidateId
    );
    await createAuditLog({
      user: req.user!.userId,
      action: "DOWNLOAD",
      module: "REPORTS",
      description: "ATS report exported",
      entityId: query.candidateId ?? query.type,
      ipAddress: req.ip,
      userAgent: req.get("user-agent"),
      metadata: {
        reportType: query.type,
        filters: {
          startDate: query.startDate,
          endDate: query.endDate,
          recruiterId: query.recruiterId,
          clientId: query.clientId,
          jobId: query.jobId,
        },
        format: query.format ?? "csv",
      },
    });

    const columns = [...new Set(rows.flatMap((row) => Object.keys(row)))];
    if (query.format === "xlsx") {
      const workbook = new ExcelJS.Workbook();
      const worksheet = workbook.addWorksheet("ATS Report");
      worksheet.addRow(columns);
      for (const row of rows) {
        worksheet.addRow(columns.map((column) => row[column] ?? ""));
      }

      const file = await workbook.xlsx.writeBuffer();
      res.setHeader(
        "Content-Type",
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
      );
      res.setHeader(
        "Content-Disposition",
        `attachment; filename="adp-ats-${query.type}-report.xlsx"`
      );
      res.status(200).send(Buffer.from(file));
      return;
    }

    const csv = [
      columns.map(escapeCsv).join(","),
      ...rows.map((row) =>
        columns.map((column) => escapeCsv(row[column])).join(",")
      ),
    ].join("\n");
    res.setHeader("Content-Type", "text/csv; charset=utf-8");
    res.setHeader(
      "Content-Disposition",
      `attachment; filename="adp-ats-${query.type}-report.csv"`
    );
    res.status(200).send("\uFEFF" + csv);
  } catch (error: unknown) {
    next(error);
  }
};
