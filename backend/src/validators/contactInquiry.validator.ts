import { z } from "zod";

export const contactInquiryIdParamsSchema = z.object({
  id: z.string().regex(/^[a-f\d]{24}$/i, "Invalid inquiry ID"),
});

export const contactInquiryStatusSchema = z.object({
  status: z.enum(["new", "in_review", "resolved"]),
});

export const contactInquirySchema = z
  .object({
    name: z.string().trim().min(2).max(150),
    email: z.string().trim().email().max(254),
    message: z.string().trim().min(2).max(3000),
  })
  .strict();

export type ContactInquiryInput = z.infer<typeof contactInquirySchema>;
