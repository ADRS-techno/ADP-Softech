import bcrypt from "bcrypt";
import User from "../models/User";

export type SuperAdminSeedResult = "created" | "exists" | "skipped";

// Creates the first super admin from ADMIN_* variables. An existing account is
// never updated, so changing these variables later has no effect.
export const ensureSuperAdmin = async (): Promise<SuperAdminSeedResult> => {
  const name = process.env.ADMIN_NAME?.trim();
  const email = process.env.ADMIN_EMAIL?.trim().toLowerCase();
  const password = process.env.ADMIN_PASSWORD;

  if (!name || !email || !password) {
    return "skipped";
  }

  const existing = await User.exists({
    $or: [{ role: "super_admin" }, { email }],
  });
  if (existing) {
    return "exists";
  }

  try {
    await User.create({
      name,
      email,
      password: await bcrypt.hash(password, 12),
      role: "super_admin",
      status: "active",
      isEmailVerified: true,
    });
  } catch (error: unknown) {
    // Another instance created the same account first.
    if ((error as { code?: number }).code === 11000) {
      return "exists";
    }
    throw error;
  }

  return "created";
};
