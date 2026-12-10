
import app from "./app";
import connectDB from "./config/database";
import { env } from "./config/env";
import { isAiProviderConfigured } from "./integrations/ai.provider";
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

      // Show AI provider status
      const aiKey = env.AI_API_KEY ?? env.GROQ_API_KEY ?? env.GEMINI_API_KEY ?? env.OPENAI_API_KEY;
      if (env.AI_PROVIDER !== "none" && aiKey && env.AI_MODEL) {
        const maskedKey = `${aiKey.slice(0, 8)}...${aiKey.slice(-4)}`;
        console.log(`AI provider:  ${env.AI_MODEL} @ ${env.AI_BASE_URL} (key: ${maskedKey})`);
      } else {
        console.log(`AI provider:  NOT configured — rule-based JD extraction only`);
        if (env.AI_PROVIDER !== "none") {
          console.log(`              Set GROQ_API_KEY or GEMINI_API_KEY in .env to enable AI parsing`);
        }
      }
    });
  } catch (error) {
    console.error("Server startup failed:", error);
    process.exit(1);
  }
};

startServer();
