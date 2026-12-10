import bcrypt from "bcrypt";
import mongoose from "mongoose";
import dotenv from "dotenv";
import User from "../models/User";
import Role, { type Permission } from "../models/Role";
import connectDB from "../config/database";

dotenv.config();

const DEFAULT_RECRUITER_PERMISSIONS: Permission[] = [
  "jobs.view",
  "jobs.create",
  "jobs.edit",
  "jobs.delete",
  "candidates.view",
  "candidates.create",
  "candidates.edit",
  "applications.view",
  "applications.edit",
  "applications.change_status",
  "inquiries.view",
  "inquiries.edit",
  "reports.view",
  "reports.export",
];

const createRecruiter = async (): Promise<void> => {
  try {
    await connectDB();

    const name = process.env.RECRUITER_NAME?.trim() || "ADP Recruiter";
    const email = (
      process.env.RECRUITER_EMAIL?.trim() || "recruiter@adpsoftech.com"
    ).toLowerCase();
    const password =
      process.env.RECRUITER_PASSWORD?.trim() || "RecruiterStrongPassword123";

    let recruiterRole = await Role.findOne({
      name: { $regex: "^Recruiter$", $options: "i" },
      isSystemRole: false,
    });

    if (!recruiterRole) {
      recruiterRole = await Role.create({
        name: "Recruiter",
        description: "Standard recruiter access for jobs, candidates, applications, and reports.",
        permissions: DEFAULT_RECRUITER_PERMISSIONS,
        isSystemRole: false,
      });
      console.log("Created default Recruiter role.");
    }

    const existingUser = await User.findOne({ email });

    if (existingUser) {
      console.log("Recruiter user already exists:", email);
      return;
    }

    const hashedPassword = await bcrypt.hash(password, 12);

    await User.create({
      name,
      email,
      password: hashedPassword,
      role: "recruiter",
      roleId: recruiterRole._id,
      status: "active",
      isEmailVerified: true,
    });

    console.log("Recruiter created successfully!");
    console.log("Email:", email);
  } catch (error) {
    console.error("Recruiter creation failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

createRecruiter();
