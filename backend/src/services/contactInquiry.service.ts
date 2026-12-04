import ContactInquiry from "../models/ContactInquiry";
import type { ContactInquiryInput } from "../validators/contactInquiry.validator";

export const createContactInquiry = async (inquiry: ContactInquiryInput) =>
  ContactInquiry.create(inquiry);

export const listContactInquiries = async () =>
  ContactInquiry.find().sort({ createdAt: -1 }).limit(200).lean();

export const updateContactInquiryStatus = async (
  inquiryId: string,
  status: "new" | "in_review" | "resolved",
) =>
  ContactInquiry.findByIdAndUpdate(
    inquiryId,
    { $set: { status } },
    { new: true, runValidators: true },
  );
