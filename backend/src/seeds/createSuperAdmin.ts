import mongoose from "mongoose";
import dotenv from "dotenv";
import connectDB from "../config/database";
import { ensureSuperAdmin } from "../services/superAdminSeed.service";

dotenv.config();

const messages = {
  created: "Super Admin created successfully!",
  exists: "Super Admin already exists!",
  skipped: "Admin credentials are missing in .env",
};

const createSuperAdmin = async (): Promise<void> => {
  try {
    await connectDB();
    console.log(messages[await ensureSuperAdmin()]);
  } catch (error) {
    console.error("Super Admin creation failed:", error);
    process.exitCode = 1;
  } finally {
    await mongoose.disconnect();
  }
};

createSuperAdmin();
