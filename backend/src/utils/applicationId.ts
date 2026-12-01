
import Application from "../models/Application";
import { nextSequence } from "../services/sequence.service";

export const generateApplicationId = async (): Promise<string> => {
  const today = new Date();

  const datePart = today
    .toISOString()
    .slice(0, 10)
    .replace(/-/g, "");

  const prefix = `ADP-APP-${datePart}`;

  const [highest] = await Application.aggregate<{ maximum: number }>([
    { $match: { applicationId: new RegExp(`^${prefix}-\\d+$`) } },
    {
      $project: {
        sequence: {
          $convert: {
            input: {
              $arrayElemAt: [{ $split: ["$applicationId", "-"] }, 3],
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
  const nextNumber = await nextSequence(
    `application-id:${datePart}`,
    highest?.maximum ?? 0
  );

  return `${prefix}-${String(nextNumber).padStart(4, "0")}`;
};
