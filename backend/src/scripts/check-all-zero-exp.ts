import mongoose from "mongoose";
import Job from "../models/Job";
import dotenv from "dotenv";

dotenv.config();

async function checkZeroExp() {
  await mongoose.connect(process.env.MONGODB_URI!);
  
  const jobs = await Job.find({ 
    minExperience: 0,
    maxExperience: 0,
    isPublished: true,
    status: { $in: ["active", "on_hold", "closed"] }
  }).select("jobId jobTitle minExperience maxExperience publicJD");
  
  console.log(`Found ${jobs.length} published jobs with 0-0 experience\n`);
  
  for (const job of jobs) {
    console.log(`${job.jobId}: ${job.jobTitle}`);
    
    // Try to find experience mentions in publicJD
    const expMatch = job.publicJD?.match(/(\d+)\s*[-–—to]\s*(\d+)\s*(?:years?|yrs?)/i);
    const plusMatch = job.publicJD?.match(/(\d+)\+\s*(?:years?|yrs?)/i);
    const minMatch = job.publicJD?.match(/(?:minimum|at least)\s+(\d+)\s*(?:years?|yrs?)/i);
    
    if (expMatch) {
      console.log(`  → Found in JD: ${expMatch[1]}-${expMatch[2]} years`);
    } else if (plusMatch) {
      console.log(`  → Found in JD: ${plusMatch[1]}+ years`);
    } else if (minMatch) {
      console.log(`  → Found in JD: ${minMatch[1]}+ years (minimum)`);
    } else {
      console.log(`  → No experience mentioned in JD`);
    }
    console.log("");
  }
  
  await mongoose.disconnect();
}

checkZeroExp();
