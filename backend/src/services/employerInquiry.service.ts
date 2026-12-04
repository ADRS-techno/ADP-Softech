import EmployerInquiry from "../models/EmployerInquiry";
import type { EmployerInquiryInput } from "../validators/employerInquiry.validator";

export const createEmployerInquiry = async (
  inquiry: EmployerInquiryInput
) => EmployerInquiry.create(inquiry);

export const listEmployerInquiries = async () =>
  EmployerInquiry.find().sort({ createdAt: -1 }).limit(200).lean();

export const updateEmployerInquiryStatus = async (
  inquiryId: string,
  status: "new" | "in_review" | "converted_to_jd",
) =>
  EmployerInquiry.findByIdAndUpdate(
    inquiryId,
    { $set: { status } },
    { new: true, runValidators: true },
  );
