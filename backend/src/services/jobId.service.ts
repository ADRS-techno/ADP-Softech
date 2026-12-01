import Job from "../models/Job";
import { nextSequence } from "./sequence.service";

export const generateJobId = async (): Promise<string> => {
  const [highest] = await Job.aggregate<{ maximum: number }>([
    { $match: { jobId: /^ADP-JD-\d+$/ } },
    {
      $project: {
        sequence: {
          $convert: {
            input: {
              $arrayElemAt: [{ $split: ["$jobId", "-"] }, 2],
            },
            to: "long",
            onError: 0,
            onNull: 0,
          },
        },
      },
    },
    { $group: { _id: null, maximum: { $max: "$sequence" } } },
  ]);
  const nextNumber = await nextSequence("job-id", highest?.maximum ?? 1000);
  return `ADP-JD-${nextNumber}`;
};
