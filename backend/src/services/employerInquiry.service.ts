import EmployerInquiry from "../models/EmployerInquiry";
import type { EmployerInquiryInput } from "../validators/employerInquiry.validator";

export const createEmployerInquiry = async (
  inquiry: EmployerInquiryInput
) => EmployerInquiry.create(inquiry);
