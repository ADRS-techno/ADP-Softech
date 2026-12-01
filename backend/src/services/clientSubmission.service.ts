import mongoose from "mongoose";
import Application from "../models/Application";
import Candidate from "../models/Candidate";
import ClientSubmission, {
  type ClientSubmissionStatus,
  type IClientSubmission,
} from "../models/ClientSubmission";
import Job from "../models/Job";
import Resume from "../models/Resume";
import { getApplicationAccessFilter, type ApplicationAccessContext } from "./applicationAccess.service";
import { createStatusHistory } from "./applicationStatusHistory.service";

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

const requestError = (message: string, statusCode = 400) =>
  Object.assign(new Error(message), { statusCode });

const assertObjectId = (id: string, message: string): void => {
  if (!mongoose.Types.ObjectId.isValid(id)) throw requestError(message);
};

const getApplicationInScope = async (
  applicationId: string,
  access: ApplicationAccessContext,
  session: mongoose.ClientSession
) => {
  assertObjectId(applicationId, "Invalid application ID");
  const accessFilter = await getApplicationAccessFilter(access, session);
  const application = await Application.findOne({
    _id: applicationId,
    ...accessFilter,
  }).session(session);
  if (!application) throw requestError("Application not found", 404);
  return application;
};

export const createClientSubmission = async (
  applicationId: string,
  recruiterId: string,
  access: ApplicationAccessContext
): Promise<IClientSubmission> => {
  assertObjectId(recruiterId, "Invalid recruiter ID");
  const session = await mongoose.startSession();

  try {
    let result: IClientSubmission | undefined;
    await session.withTransaction(async () => {
      const application = await getApplicationInScope(
        applicationId,
        access,
        session
      );
      if (!application.resume || !application.resumeVersion) {
        throw requestError(
          "A resume version must be linked before client submission",
          409
        );
      }

      const [candidate, job, resume] = await Promise.all([
        Candidate.findById(application.candidate).session(session),
        Job.findById(application.job).session(session),
        Resume.findOne({
          _id: application.resume,
          candidate: application.candidate,
          version: application.resumeVersion,
        }).session(session),
      ]);
      if (!candidate) {
        throw requestError("Application candidate was not found", 404);
      }
      if (
        candidate.consent !== true ||
        !candidate.consentAt ||
        candidate.clientSharingConsent !== true
      ) {
        throw requestError(
          "Candidate consent for client sharing is required",
          409
        );
      }
      if (!job) throw requestError("Application job was not found", 404);
      if (!resume) {
        throw requestError(
          "Application resume version reference is invalid",
          409
        );
      }

      const existing = await ClientSubmission.exists({
        application: application._id,
        resumeVersion: resume.version,
      }).session(session);
      if (existing) {
        throw requestError(
          "This resume version has already been submitted to the client",
          409
        );
      }

      const submission = new ClientSubmission({
        application: application._id,
        candidate: application.candidate,
        job: job._id,
        client: job.client,
        resume: resume._id,
        resumeVersion: resume.version,
        recruiter: recruiterId,
        submittedAt: new Date(),
        status: "submitted",
        statusHistory: [
          {
            status: "submitted",
            changedBy: recruiterId,
            changedAt: new Date(),
          },
        ],
      });
      await submission.save({ session });

      if (application.status !== "submitted_to_client") {
        const previousStatus = application.status;
        application.status = "submitted_to_client";
        await application.save({ session });
        await createStatusHistory(
          application._id.toString(),
          previousStatus,
          "submitted_to_client",
          recruiterId,
          "Submitted to client",
          session
        );
      }

      result = submission;
    });

    if (!result) throw new Error("Client submission could not be created");
    return result;
  } catch (error: unknown) {
    if (isDuplicateKeyError(error)) {
      throw requestError(
        "This resume version has already been submitted to the client",
        409
      );
    }
    throw error;
  } finally {
    await session.endSession();
  }
};

export const getClientSubmissions = async (
  applicationId: string,
  access: ApplicationAccessContext,
  page = 1,
  limit = 20
) => {
  const session = await mongoose.startSession();
  try {
    const application = await getApplicationInScope(
      applicationId,
      access,
      session
    );
    const query = { application: application._id };
    const [submissions, total] = await Promise.all([
      ClientSubmission.find(query)
        .populate("client", "companyName")
        .populate("recruiter", "name email")
        .populate("resume", "originalFileName mimeType fileSize version")
        .populate("statusHistory.changedBy", "name")
        .sort({ submittedAt: -1 })
        .skip((page - 1) * limit)
        .limit(limit),
      ClientSubmission.countDocuments(query),
    ]);

    return {
      submissions,
      pagination: {
        total,
        page,
        limit,
        totalPages: Math.ceil(total / limit),
      },
    };
  } finally {
    await session.endSession();
  }
};

export const updateClientSubmission = async (
  submissionId: string,
  data: { status: ClientSubmissionStatus; feedback?: string },
  recruiterId: string,
  access: ApplicationAccessContext
): Promise<IClientSubmission> => {
  assertObjectId(submissionId, "Invalid client submission ID");
  assertObjectId(recruiterId, "Invalid recruiter ID");
  const session = await mongoose.startSession();

  try {
    let result: IClientSubmission | undefined;
    await session.withTransaction(async () => {
      const submission = await ClientSubmission.findById(submissionId).session(
        session
      );
      if (!submission) throw requestError("Client submission not found", 404);

      const application = await getApplicationInScope(
        submission.application.toString(),
        access,
        session
      );
      const nextFeedback =
        data.feedback === undefined ? submission.feedback : data.feedback.trim();
      if (
        submission.status === data.status &&
        submission.feedback === (nextFeedback || undefined)
      ) {
        throw requestError("Client submission is already in this state", 409);
      }

      submission.status = data.status;
      submission.feedback = nextFeedback || undefined;
      submission.statusHistory.push({
        status: data.status,
        feedback: nextFeedback || undefined,
        changedBy: new mongoose.Types.ObjectId(recruiterId),
        changedAt: new Date(),
      });
      await submission.save({ session });

      const applicationStatus =
        data.status === "client_approved"
          ? "client_approved"
          : data.status === "client_rejected"
            ? "client_rejected"
            : undefined;
      if (
        applicationStatus &&
        application.status === "submitted_to_client"
      ) {
        const previousStatus = application.status;
        application.status = applicationStatus;
        await application.save({ session });
        await createStatusHistory(
          application._id.toString(),
          previousStatus,
          applicationStatus,
          recruiterId,
          nextFeedback,
          session
        );
      }

      result = submission;
    });

    if (!result) throw new Error("Client submission could not be updated");
    return result;
  } finally {
    await session.endSession();
  }
};
