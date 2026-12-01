import SequenceCounter from "../models/SequenceCounter";

const isDuplicateKeyError = (error: unknown): boolean =>
  typeof error === "object" &&
  error !== null &&
  "code" in error &&
  error.code === 11000;

export const nextSequence = async (
  name: string,
  minimumValue = 0
): Promise<number> => {
  try {
    await SequenceCounter.updateOne(
      { _id: name },
      { $max: { value: minimumValue } },
      { upsert: true }
    );
  } catch (error: unknown) {
    if (!isDuplicateKeyError(error)) throw error;
    await SequenceCounter.updateOne(
      { _id: name },
      { $max: { value: minimumValue } }
    );
  }

  const counter = await SequenceCounter.findOneAndUpdate(
    { _id: name },
    { $inc: { value: 1 } },
    { new: true }
  );
  if (!counter) throw new Error("Sequence counter could not be updated");
  return counter.value;
};
