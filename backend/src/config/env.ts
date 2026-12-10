import dotenv from "dotenv";
import { z } from "zod";

dotenv.config();

const envSchema = z.object({
  PORT: z.coerce.number().default(5000),
  // A local-only fallback keeps the API runnable for development. Production
  // deployments must provide a real JWT secret.
  JWT_SECRET: z
    .string()
    .min(1, "JWT_SECRET is required")
    .default("development-only-change-this-jwt-secret"),

  JWT_EXPIRES_IN: z.string().default("1d"),
  NODE_ENV: z
    .enum(["development", "production", "test"])
    .default("development"),

  FRONTEND_URL: z
    .string()
    .default(
      "http://localhost:3000,http://localhost:3001,https://adp-softech.vercel.app"
    )
    .transform((value) =>
      value
        .split(",")
        .map((origin) => origin.trim())
        .filter(Boolean)
    )
    .pipe(z.array(z.string().url()).min(1))
    .transform((origins) => origins.map((origin) => new URL(origin).origin)),

  MONGODB_URI: z
    .string()
    .min(1, "MONGODB_URI is required")
    .refine(
      (value) => !/YOUR_CLUSTER/i.test(value),
      "MONGODB_URI still contains the Atlas placeholder. Replace YOUR_CLUSTER with your cluster hostname from MongoDB Atlas."
    ),

  // Cloudinary is optional at startup. Upload and download features validate
  // this configuration when they are used.
  CLOUDINARY_CLOUD_NAME: z.string().min(1).optional(),
  CLOUDINARY_API_KEY: z.string().min(1).optional(),
  CLOUDINARY_API_SECRET: z.string().min(1).optional(),

  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.preprocess(
    (value) => (value === undefined || value === "" ? undefined : Number(value)),
    z.number().int().positive().optional()
  ),
  SMTP_SECURE: z
    .enum(["true", "false"])
    .default("false")
    .transform((value) => value === "true"),
  SMTP_USER: z.string().optional(),
  SMTP_PASSWORD: z.string().optional(),
  SMTP_FROM: z.string().optional(),

  // Optional AI provider used for structured JD extraction. When these values
  // are not configured the parser falls back to deterministic rule-based
  // extraction, so the API stays usable without an external dependency.
  AI_PROVIDER: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.enum(["none", "openai_compatible"]).default("none")
  ),
  // AI_API_KEY (generic), GROQ_API_KEY, GEMINI_API_KEY, and OPENAI_API_KEY are all accepted.
  // Priority: AI_API_KEY > GROQ_API_KEY > GEMINI_API_KEY > OPENAI_API_KEY
  AI_API_KEY: z
    .preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().min(1).optional()
    )
    .optional(),
  GROQ_API_KEY: z
    .preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().min(1).optional()
    )
    .optional(),
  GEMINI_API_KEY: z
    .preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().min(1).optional()
    )
    .optional(),
  OPENAI_API_KEY: z
    .preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().min(1).optional()
    )
    .optional(),
  AI_BASE_URL: z.preprocess(
    (value) => (value === "" ? undefined : value),
    z.string().url().default("https://api.openai.com/v1")
  ),
  AI_MODEL: z
    .preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().min(1).optional()
    )
    .optional(),
  OPENAI_MODEL: z
    .preprocess(
      (value) => (value === "" ? undefined : value),
      z.string().min(1).optional()
    )
    .optional(),
  AI_TIMEOUT_MS: z.preprocess(
    (value) => (value === undefined || value === "" ? undefined : Number(value)),
    z.number().int().min(1000).max(120000).default(20000)
  ),
});

export const env = envSchema.parse(process.env);
