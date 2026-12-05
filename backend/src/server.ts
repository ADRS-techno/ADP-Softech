
import app from "./app";
import connectDB from "./config/database";
import { env } from "./config/env";
import { startATSRecoveryWorker } from "./services/ats.service";
import { ensureSuperAdmin } from "./services/superAdminSeed.service";

const startServer = async (): Promise<void> => {
  try {
    if (
      env.NODE_ENV === "production" &&
      env.JWT_SECRET === "development-only-change-this-jwt-secret"
    ) {
      throw new Error("JWT_SECRET must be set in production");
    }

    await connectDB();
    console.log(`Super Admin seed: ${await ensureSuperAdmin()}`);
    startATSRecoveryWorker();

    app.listen(env.PORT, () => {
      console.log(`ADP-Softech backend running on port ${env.PORT}`);
      console.log(`Server URL: http://localhost:${env.PORT}`);
      console.log(`Environment: ${env.NODE_ENV}`);
    });
  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
};

startServer();
