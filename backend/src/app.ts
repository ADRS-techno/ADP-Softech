import express, { Application } from "express";
import cors from "cors";
import cookieParser from "cookie-parser";
import helmet from "helmet";
import swaggerUi from "swagger-ui-express";
import { env } from "./config/env";
import { openApiDocument } from "./docs/openapi";
import authRoutes from "./routes/auth.routes";
import clientRoutes from "./routes/client.routes";
import userRoutes from "./routes/user.routes";
import jobRoutes from "./routes/job.routes";
import jobDescriptionRoutes from "./routes/jobDescription.routes";
import candidateRoutes from "./routes/candidate.routes";
import applicationRoutes from "./routes/application.routes";
import applicationNoteRoutes from "./routes/applicationNote.routes";
import applicationStatusHistoryRoutes from "./routes/applicationStatusHistory.routes";
import dashboardRoutes from "./routes/dashboard.routes";
import resumeRoutes from "./routes/resume.routes";
import errorMiddleware from "./middleware/error.middleware";
import { csrfProtection } from "./middleware/csrf.middleware";
import reportsRoutes from "./routes/reports.routes";
import roleRoutes from "./routes/role.routes";
import systemSettingRoutes from "./routes/systemSetting.routes";
import websiteContentRoutes from "./routes/websiteContent.routes";
import auditLogRoutes from "./routes/auditLog.routes";
import atsRoutes from "./routes/ats.routes";
import atsReportsRoutes from "./routes/atsReports.routes";
import employerInquiryRoutes from "./routes/employerInquiry.routes";
import contactInquiryRoutes from "./routes/contactInquiry.routes";

const app: Application = express();

app.set("trust proxy", 1);

// Security
app.use(helmet({
  contentSecurityPolicy: {
    directives: {
      defaultSrc: ["'self'"],
      scriptSrc: ["'self'", "'unsafe-inline'", "https://unpkg.com"],
      styleSrc: ["'self'", "'unsafe-inline'", "https://unpkg.com"],
      imgSrc: ["'self'", "data:", "https:"],
    },
  },
}));

// CORS
app.use(cors({
  origin: (origin, callback) => {
    callback(null, !origin || env.FRONTEND_URL.includes(origin));
  },
  credentials: true
}));

// Cookies and cross-site request protection
app.use(cookieParser());
app.use(csrfProtection);

// Body parsing
// The JD parse endpoint accepts large pasted job descriptions, so it gets a
// dedicated parser with a 1 MB limit before the default application parser.
app.use(
  "/api/jobs/parse",
  express.json({ limit: "1mb" }),
  express.urlencoded({ extended: true, limit: "1mb" })
);
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Home route
app.get("/", (_req, res) => {
  res.status(200).json({
    success: true,
    message: "ADP-Softech Backend is running!"
  });
});

// Health check
app.get("/api/health", (_req, res) => {
  res.status(200).json({
    success: true,
    status: "healthy",
    service: "ADP-Softech Backend",
    timestamp: new Date().toISOString()
  });
});

app.get("/api-docs.json", (_req, res) => {
  res.status(200).json(openApiDocument);
});
app.use("/api-docs", swaggerUi.serve, swaggerUi.setup(openApiDocument));

// Auth routes
app.use("/api/auth", authRoutes);

// User routes
app.use("/api/users", userRoutes);

// Client routes
app.use("/api/clients", clientRoutes);

// job routes
app.use("/api/jobs", jobRoutes);

// job description routes
app.use("/api/job-descriptions", jobDescriptionRoutes);

// candidate routes
app.use("/api/candidates", candidateRoutes);

// application routes
app.use("/api/applications", applicationRoutes);
app.use("/api/employer-inquiries", employerInquiryRoutes);
app.use("/api/contact-inquiries", contactInquiryRoutes);

//applicaton notes
app.use("/api/application-notes", applicationNoteRoutes);

// application History
app.use("/api/application-status-history", applicationStatusHistoryRoutes);

// dashboard
app.use("/api/dashboard", dashboardRoutes);

// ATS reports
app.use("/api/reports/ats", atsReportsRoutes);

// reports
app.use("/api/reports", reportsRoutes);

// ATS
app.use("/api/ats", atsRoutes);

// Role routes
app.use("/api/roles", roleRoutes);

app.use("/api/super-admin/settings", systemSettingRoutes);

// Auditlog
app.use("/api/super-admin/audit-logs", auditLogRoutes);

// Website Content routes
app.use("/api/website-content", websiteContentRoutes);

// resume routes
app.use("/api/resumes", resumeRoutes);

app.use(errorMiddleware);

export default app;