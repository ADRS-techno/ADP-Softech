import { apiRequest } from "@/services/api-client";

type InquiryResponse = {
  success: boolean;
  message: string;
  notificationStatus?: "sent" | "disabled" | "failed";
  inquiry: {
    id: string;
    receivedAt: string;
    status: string;
  };
};

export type EmployerInquiryRecord = {
  _id: string;
  companyName: string;
  contactPerson: string;
  email: string;
  phone?: string;
  jobTitle: string;
  skills: string;
  experience?: string;
  positions: number;
  workMode: string;
  location: string;
  engagementType: string;
  timeline?: string;
  message?: string;
  status: "new" | "in_review" | "converted_to_jd";
  createdAt: string;
};

export type ContactInquiryRecord = {
  _id: string;
  name: string;
  email: string;
  message: string;
  status: "new" | "in_review" | "resolved";
  createdAt: string;
};

export type EmployerInquiryInput = {
  companyName: string;
  contactPerson: string;
  email: string;
  phone?: string;
  jobTitle: string;
  skills: string;
  experience?: string;
  positions: number;
  workMode: "Remote" | "Hybrid" | "On-site";
  location: string;
  engagementType: "Permanent" | "Contract" | "Contract-to-hire" | "Dedicated team";
  timeline?: string;
  message?: string;
};

export type ContactInquiryInput = {
  name: string;
  email: string;
  message: string;
};

export async function submitEmployerInquiry(
  input: EmployerInquiryInput,
): Promise<InquiryResponse["inquiry"] & { notificationStatus?: InquiryResponse["notificationStatus"] }> {
  const response = await apiRequest<InquiryResponse>("/employer-inquiries", {
    method: "POST",
    body: input,
    token: null,
  });
  return { ...response.inquiry, notificationStatus: response.notificationStatus };
}

export async function submitContactInquiry(
  input: ContactInquiryInput,
): Promise<InquiryResponse["inquiry"] & { notificationStatus?: InquiryResponse["notificationStatus"] }> {
  const response = await apiRequest<InquiryResponse>("/contact-inquiries", {
    method: "POST",
    body: input,
    token: null,
  });
  return { ...response.inquiry, notificationStatus: response.notificationStatus };
}

export async function getAdminInquiries(): Promise<{
  employer: EmployerInquiryRecord[];
  contact: ContactInquiryRecord[];
}> {
  const [employer, contact] = await Promise.all([
    apiRequest<{ inquiries: EmployerInquiryRecord[] }>("/employer-inquiries"),
    apiRequest<{ inquiries: ContactInquiryRecord[] }>("/contact-inquiries"),
  ]);
  return { employer: employer.inquiries, contact: contact.inquiries };
}

export async function updateEmployerInquiryStatus(
  id: string,
  status: EmployerInquiryRecord["status"],
): Promise<void> {
  await apiRequest(`/employer-inquiries/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: { status },
  });
}

export async function updateContactInquiryStatus(
  id: string,
  status: ContactInquiryRecord["status"],
): Promise<void> {
  await apiRequest(`/contact-inquiries/${encodeURIComponent(id)}/status`, {
    method: "PATCH",
    body: { status },
  });
}
