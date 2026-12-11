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
import { extractJobDescriptionFieldsWithRules } from "../services/jdRuleParser.service";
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
  return /^(deployment\s+type|work\s+mode|location|good\s+morning|hello|hi\s+team|greetings|dear|exp:|budget|[–\-—])/i.test(title);
};

const hasIssues = (title: string): boolean => {
  return hasPrefix(title) || /[*_]/.test(title) || isMetadataOrGreeting(title);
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

    // Find jobs with problematic titles (prefixes, markdown, or metadata-like titles)
    const jobs = await Job.find({
      $or: [
        { jobTitle: /^as\s+a\s+/i },
        { jobTitle: /^as\s+an\s+/i },
        { jobTitle: /^hiring\s+for\s+/i },
        { jobTitle: /^looking\s+for\s+/i },
        { jobTitle: /^\w{2,6}\s+as\s+a\s+/i },
        { jobTitle: /[*_]/ },  // Contains markdown formatting
        { jobTitle: /^(deployment\s+type|work\s+mode|location|good\s+morning|hello|hi\s+team|greetings|budget|exp:)/i },  // Metadata or greetings
        { jobTitle: /^[–\-—]/ },  // Starts with dash
        { jobTitle: /^(?:job\s+)?title\s*[:：]/i },  // Job Title:, Title:
      ],
    }).select("jobId jobTitle jobDescription publicJD mandatorySkills");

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

      // Try to re-extract from publicJD first (for manually created jobs)
      if (job.publicJD) {
        const firstLine = job.publicJD.split(/\r?\n/)[0]?.trim();
        if (firstLine && firstLine.length > 3 && firstLine.length < 120) {
          // Check if first line looks like a title (not a sentence, not too long)
          if (!/[.!?]$/.test(firstLine) && firstLine.split(/\s+/).length <= 10) {
            newTitle = firstLine;
          }
        }
      }

      // Try to re-extract from job description if still bad
      if ((newTitle === oldTitle || hasIssues(newTitle)) && job.jobDescription) {
        const extracted = extractJobDescriptionFieldsWithRules(
          job.jobDescription
        );
        if (extracted.jobTitle && extracted.jobTitle !== oldTitle) {
          newTitle = extracted.jobTitle;
        }
      }

      // If extraction didn't help or no JD, manually strip the prefix
      if (newTitle === oldTitle || hasPrefix(newTitle)) {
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
      }

      // Clean markdown formatting
      newTitle = cleanMarkdown(newTitle);
      
      // Strip leading dashes
      newTitle = newTitle.replace(/^[–\-—]+\s*/, "");

      // Capitalize first letter if needed
      if (newTitle && newTitle[0] === newTitle[0].toLowerCase()) {
        newTitle = newTitle[0].toUpperCase() + newTitle.slice(1);
      }
      
      // If still empty or too short, try to infer from skills
      if (!newTitle || newTitle.length < 3) {
        const skills = job.mandatorySkills || [];
        if (skills.includes("Python") && skills.includes("Artificial Intelligence")) {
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
