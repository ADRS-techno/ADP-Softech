export type BackendUserRole = "super_admin" | "recruiter";
export type BackendUserStatus = "active" | "inactive";

export type ApiUser = {
  _id?: string;
  id?: string;
  name: string;
  email: string;
  role: BackendUserRole;
  roleId?: string | { _id: string; name: string; permissions?: string[] } | null;
  permissions?: string[];
  status: BackendUserStatus;
  lastLogin?: string;
  createdAt?: string;
  updatedAt?: string;
};

export type AuthSession = {
  token: string;
  user: ApiUser;
};

export type ApiClient = {
  _id: string;
  companyName: string;
  industry?: string;
  website?: string;
  contactPerson: string;
  contactEmail: string;
  contactPhone?: string;
  address?: string;
  status: "active" | "inactive";
  createdAt?: string;
  updatedAt?: string;
};

export type BackendJobStatus =
  | "draft"
  | "active"
  | "on_hold"
  | "closed"
  | "archived";

export type BackendWorkMode = "remote" | "hybrid" | "onsite";

export type BackendEngagementType =
  | "permanent"
  | "contract"
  | "contract_to_hire"
  | "other";

export type ApiJob = {
  _id: string;
  jobId: string;
  jobTitle: string;
  client: string | ApiClient;
  originalJDFile?: string;
  publicJD?: string;
  minExperience: number;
  maxExperience: number;
  mandatorySkills: string[];
  preferredSkills: string[];
  responsibilities?: string;
  education?: string;
  location: string;
  workMode: BackendWorkMode;
  workTimings?: string;
  timeZone?: string;
  engagementType: BackendEngagementType;
  budget?: string;
  showBudgetPublicly: boolean;
  eligibility?: string;
  positions: number;
  deadline?: string;
  recruiterOwner?: string | ApiUser;
  status: BackendJobStatus;
  isPublished: boolean;
  createdAt: string;
  updatedAt: string;
};

export type CreateJobPayload = {
  jobTitle: string;
  client?: string;
  publicJD?: string;
  minExperience: number;
  maxExperience: number;
  mandatorySkills: string[];
  preferredSkills?: string[];
  responsibilities?: string;
  education?: string;
  location: string;
  workMode: BackendWorkMode;
  workTimings?: string;
  timeZone?: string;
  engagementType: BackendEngagementType;
  budget?: string;
  showBudgetPublicly?: boolean;
  eligibility?: string;
  positions: number;
  deadline?: string;
  recruiterOwner?: string;
  status?: BackendJobStatus;
  isPublished?: boolean;
};
  deadline?: string;
  recruiterOwner?: string;
};

export type BackendApplicationStatus =
  | "new_application"
  | "resume_under_review"
  | "shortlisted"
  | "technical_screening"
  | "interview_scheduled"
  | "selected"
  | "rejected"
  | "on_hold"
  | "submitted_to_client"
  | "client_approved"
  | "client_rejected"
  | "hired";

export type ApiCandidateRef = {
  _id: string;
  fullName?: string;
  name?: string;
  email?: string;
  mobileNumber?: string;
  location?: string;
  currentLocation?: string;
  totalExperience?: number;
  relevantExperience?: number;
  currentNoticePeriod?: string;
  primarySkills?: string[];
};

export type ApiApplicationResume = {
  _id: string;
  originalFileName: string;
  mimeType: string;
  fileSize: number;
  version: number;
  uploadedAt: string;
};

export type ApiApplicationSubmission = {
  resume?: string | ApiApplicationResume;
  resumeVersion?: number;
  submittedAt: string;
};

export type ApiApplication = {
  _id: string;
  applicationId: string;
  candidate: string | ApiCandidateRef;
  job: string | ApiJob;
  resume?: string | ApiApplicationResume;
  status: BackendApplicationStatus;
  atsScore?: number;
  resumeVersion?: number;
  jdVersion?: string;
  jdVersionNumber?: number;
  tags?: string[];
  submissionHistory?: ApiApplicationSubmission[];
  appliedAt: string;
  createdAt: string;
  updatedAt: string;
};

export type ApiApplicationNote = {
  _id: string;
  application: string;
  recruiter?: string | ApiUser;
  note: string;
  createdAt: string;
};

export type ApiApplicationStatusHistory = {
  _id: string;
  application: string;
  previousStatus?: BackendApplicationStatus | null;
  newStatus: BackendApplicationStatus;
  changedBy?: string | ApiUser;
  remarks?: string;
  changedAt?: string;
  createdAt?: string;
};

export type ApiDashboardData = {
  activeJDs: number;
  newApplications: number;
  shortlisted: number;
  interviewScheduled: number;
  submittedToClient: number;
  selected: number;
  rejected: number;
  onHold: number;
  totalCandidates: number;
  applicationsByJD: Array<{
    jobId: string;
    jobTitle: string;
    applicationCount: number;
  }>;
};

export type DashboardFilters = {
  startDate?: string;
  endDate?: string;
  recruiterId?: string;
  clientId?: string;
  jobId?: string;
};

export type ApiRole = { _id: string; name: string; description: string; permissions: string[]; isSystemRole: boolean; createdAt: string; updatedAt: string };
export type ApiSystemSettings = {
  _id?: string;
  companyName: string;
  companyEmail: string;
  companyPhone?: string;
  timezone: string;
  dateFormat: string;
  applicationName: string;
  maintenanceMode: boolean;
  notificationSettings: {
    candidateAcknowledgementEnabled: boolean;
    internalNotificationEnabled: boolean;
    internalRecipients: string[];
  };
};
export type ApiWebsiteContent = { _id: string; pageName: string; slug: string; title: string; content: string; metaTitle?: string; metaDescription?: string; status: "draft" | "published" | "archived"; createdAt: string; updatedAt: string };
export type ApiAuditLog = { _id: string; userName?: string; userEmail?: string; action: string; module: string; description: string; entityId?: string; ipAddress?: string; userAgent?: string; metadata?: Record<string, unknown>; createdAt: string };
export type ApiResume = { _id?: string; id?: string; candidate: string; originalFileName: string; mimeType: string; fileSize: number; version: number; uploadedAt: string; createdAt?: string };
export type ApiReports = { dashboardMetrics: { totalApplications: number; totalCandidates: number; totalJobs: number; activeJobs: number; statusCounts: Record<string, number> }; jdWiseReport: Array<{ jobId: string; jobTitle: string; totalApplications: number; statusCounts: Record<string, number> }>; recruiterReport: Array<{ recruiterId: string; recruiterName: string; totalJobs: number; totalApplications: number; selected: number; rejected: number }> };
