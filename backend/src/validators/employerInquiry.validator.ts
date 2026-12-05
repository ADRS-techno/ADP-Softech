import { z } from "zod";

export const inquiryIdParamsSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, "Invalid inquiry ID"),
});

export const employerInquiryStatusSchema = z.object({
  status: z.enum(["new", "in_review", "converted_to_jd"]),
});

export const employerInquirySchema = z
  .object({
    companyName: z.string().trim().min(2).max(150),
    contactPerson: z.string().trim().min(2).max(150),
    email: z.string().trim().email().max(254),
    phone: z.string().trim().max(40).optional(),
    jobTitle: z.string().trim().min(2).max(200),
    skills: z.string().trim().min(2).max(3000),
    experience: z.string().trim().max(100).optional(),
    positions: z.coerce.number().int().min(1).max(10000),
    workMode: z
      .enum(["Remote", "Hybrid", "On-site"])
      .transform((value) => {
        const workModes = {
          Remote: "remote",
          Hybrid: "hybrid",
          "On-site": "onsite",
        } as const;
        return workModes[value];
      }),
    location: z.string().trim().min(2).max(150),
    engagementType: z
      .enum(["Permanent", "Contract", "Contract-to-hire", "Dedicated team"])
      .transform((value) =>
        ({
          Permanent: "permanent",
          Contract: "contract",
          "Contract-to-hire": "contract_to_hire",
          "Dedicated team": "dedicated_team",
        })[value]
      ),
    timeline: z.string().trim().max(100).optional(),
    message: z.string().trim().max(3000).optional(),
  })
  .strict();

export type EmployerInquiryInput = z.infer<typeof employerInquirySchema>;
