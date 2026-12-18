/**
 * Migration script to fix job titles that contain prefixes like "As a", "Hiring for", etc.
 * 
 * This re-extracts job titles from existing job descriptions using the updated
 * title extraction logic with prefix stripping.
 * 
 * Usage: npm run fix-job-titles
 */

import mongoose from "mongoose";
import Job from "../models/Job";
import {
  extractJobDescriptionFieldsWithRules,
  extractRoleFromProse,
  isNonTitleHeadingOrMetadata,
} from "../services/jdRuleParser.service";
import dotenv from "dotenv";

dotenv.config();

const MONGODB_URI = process.env.MONGODB_URI || "mongodb://localhost:27017/ats";

const TITLE_PREFIX_PATTERNS = [
  /^as\s+a\s+/i,
  /^as\s+an\s+/i,
  /^hiring\s+for\s+/i,
  /^looking\s+for\s+/i,
  /^we\s+are\s+looking\s+for\s+/i,
  /^we're\s+looking\s+for\s+/i,
  /^\w{2,6}\s+as\s+a\s+/i,
  /^(?:job\s+)?title\s*[:：]\s*[:：]?/i,  // Job Title:, Title:, Job Title : :
];

const hasPrefix = (title: string): boolean => {
  return TITLE_PREFIX_PATTERNS.some((pattern) => pattern.test(title));
};

const cleanMarkdown = (title: string): string => {
  // Remove markdown formatting: *, **, _, __, etc.
  return title
    .replace(/\*+/g, '')  // Remove asterisks
    .replace(/_+/g, '')   // Remove underscores
    .replace(/\s+/g, ' ') // Normalize whitespace
    .trim();
};

const isMetadataOrGreeting = (title: string): boolean => {
  return isNonTitleHeadingOrMetadata(title) ||
    /^untitled$/i.test(title.trim()) ||
    /^(deployment(?:\s+type)?|work\s+mode|engagement|domain|contract\s+duration|start\s+date|joining\s+date|location|good\s+morning|hello|hi\s+team|greetings|dear|exp:|budget|[–\-—])/i.test(title) ||
    /\byou\s+will\s+be\b/i.test(title) ||
    /\bwill\s+be\s+(based|responsible|working|located)\b/i.test(title);
};

const hasIssues = (title: string): boolean => {
  return (
    hasPrefix(title) ||
    /[*_]/.test(title) ||
    isMetadataOrGreeting(title) ||
    /^(?:job\s+description|jd)\s*[:：\-–—]/i.test(title) ||
    /^(?:giving|building|developing|managing|creating|maintaining|ensuring|stakeholder)\b/i.test(title)
  );
};

const extractFirstSentence = (text: string): string => {
  // Extract first line or sentence from job description
  const firstLine = text.split(/\r?\n/)[0]?.trim();
  if (!firstLine) return "";
  
  // If line ends with period or is very long, extract up to first sentence
  const match = firstLine.match(/^[^.!?]+/);
  return match ? match[0].trim() : firstLine;
};

async function fixJobTitles() {
  try {
    console.log("Connecting to MongoDB...");
    await mongoose.connect(MONGODB_URI);
    console.log("Connected to MongoDB");

    // Find all jobs and filter in memory using the unified issue detector
    const allJobs = await Job.find({}).select(
      "jobId jobTitle jobDescription publicJD responsibilities mandatorySkills"
    );
    const jobs = allJobs.filter((job) => hasIssues(job.jobTitle));

    console.log(`\nFound ${jobs.length} jobs with problematic titles\n`);

    if (jobs.length === 0) {
      console.log("No jobs need fixing. All titles are clean.");
      return;
    }

    let fixedCount = 0;
    let skippedCount = 0;

    for (const job of jobs) {
      const oldTitle = job.jobTitle;

      if (!hasIssues(oldTitle)) {
        console.log(`⏭️  Skipping: "${oldTitle}" (no issues detected)`);
        skippedCount++;
        continue;
      }

      let newTitle = oldTitle;

      // Re-extract with the updated parser from the stored JD text first
      // (handles metadata/heading/fragment titles like "Deployment Type:
      // Onsite", "Engagement: Contract", "Key Responsibilities").
      const storedText = [job.publicJD ?? "", job.responsibilities ?? ""]
        .filter(Boolean)
        .join("\n");
      if (storedText) {
        const reExtracted = extractJobDescriptionFieldsWithRules(storedText).jobTitle;
        if (reExtracted && reExtracted !== oldTitle && !hasIssues(reExtracted)) {
          newTitle = reExtracted;
        }
      }

      // Try "looking for a <Role>" inside stored text when rule parser had no standalone title line
      if (newTitle === oldTitle && storedText) {
        const roleMatch = extractRoleFromProse(storedText);
        if (roleMatch && !hasIssues(roleMatch)) {
          newTitle = roleMatch;
        }
      }

      // Try to re-extract from publicJD first (for manually created jobs)
      if (newTitle === oldTitle && job.publicJD) {
        const firstLine = job.publicJD.split(/\r?\n/)[0]?.trim();
        if (firstLine && firstLine.length > 3 && firstLine.length < 120) {
          // Check if first line looks like a title (not a sentence, not too long)
          if (!/[.!?]$/.test(firstLine) && firstLine.split(/\s+/).length <= 10 && !hasIssues(firstLine)) {
            newTitle = firstLine;
          }
        }
      }

      // If extraction didn't help or no JD, manually strip the prefix when applicable
      if (newTitle === oldTitle || hasPrefix(newTitle)) {
        if (hasPrefix(newTitle)) {
          for (const pattern of TITLE_PREFIX_PATTERNS) {
            if (pattern.test(newTitle)) {
              newTitle = newTitle.replace(pattern, "").trim();
              break;
            }
          }

          // Extract up to comma or first clause
          const commaIndex = newTitle.indexOf(",");
          if (commaIndex > 0 && commaIndex < 100) {
            newTitle = newTitle.slice(0, commaIndex).trim();
          }
        } else if (isMetadataOrGreeting(newTitle) || hasIssues(newTitle)) {
          newTitle = "";
        }
      }

      // Clean markdown formatting
      newTitle = cleanMarkdown(newTitle);
      
      // Strip leading dashes
      newTitle = newTitle.replace(/^[–\-—]+\s*/, "");

      // Capitalize first letter if needed
      if (newTitle && newTitle[0] === newTitle[0].toLowerCase()) {
        newTitle = newTitle[0].toUpperCase() + newTitle.slice(1);
      }
      
      // If still empty or too short or still invalid, try to infer from JD / skills
      if (!newTitle || newTitle.length < 3 || hasIssues(newTitle)) {
        const skills = job.mandatorySkills || [];
        if (skills.includes("Golang") && (skills.includes("React.js") || skills.includes("PostgreSQL"))) {
          newTitle = /backend-focused/i.test(storedText)
            ? "Backend Engineer (Golang, React & AWS)"
            : "Golang / React Full Stack Engineer";
        } else if (skills.includes("Python") && skills.includes("Artificial Intelligence")) {
          newTitle = "AI/ML Engineer";
        } else if (skills.includes("React.js") || skills.includes("TypeScript")) {
          newTitle = "Full Stack Developer";
        } else if (skills.includes("Java")) {
          newTitle = "Java Developer";
        }
      }

      if (newTitle && newTitle !== oldTitle) {
        job.jobTitle = newTitle;
        await job.save();
        console.log(`✅ Fixed: "${oldTitle}" → "${newTitle}"`);
        fixedCount++;
      } else {
        console.log(`⚠️  Could not fix: "${oldTitle}"`);
        skippedCount++;
      }
    }

    console.log(`\n📊 Summary:`);
    console.log(`   Fixed: ${fixedCount}`);
    console.log(`   Skipped: ${skippedCount}`);
    console.log(`   Total: ${jobs.length}`);
  } catch (error) {
    console.error("Error fixing job titles:", error);
    process.exit(1);
  } finally {
    await mongoose.disconnect();
    console.log("\nDisconnected from MongoDB");
  }
}

fixJobTitles();
