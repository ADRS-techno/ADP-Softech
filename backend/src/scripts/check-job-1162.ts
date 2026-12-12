import mongoose from "mongoose";
import Job from "../models/Job";
import dotenv from "dotenv";

dotenv.config();

async function checkJob() {
  await mongoose.connect(process.env.MONGODB_URI!);
  
  const job = await Job.findOne({ jobId: "ADP-JD-1162" })
    .select("jobId jobTitle minExperience maxExperience publicJD");
  
  if (!job) {
    console.log("Job not found");
    return;
  }

  console.log(`Job ID: ${job.jobId}`);
  console.log(`Title: ${job.jobTitle}`);
  console.log(`Min Experience: ${job.minExperience}`);
  console.log(`Max Experience: ${job.maxExperience}`);
  console.log(`\nPublic JD (first 1000 chars):`);
  console.log(job.publicJD?.substring(0, 1000) || "No public JD");
  
  await mongoose.disconnect();
}

checkJob();
