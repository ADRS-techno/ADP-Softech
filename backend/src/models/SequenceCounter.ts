import mongoose, { Schema, type Document } from "mongoose";

export interface ISequenceCounter extends Document<string> {
  value: number;
}

const sequenceCounterSchema = new Schema<ISequenceCounter>({
  _id: { type: String, required: true },
  value: { type: Number, required: true, min: 0, default: 0 },
});

export default mongoose.model<ISequenceCounter>(
  "SequenceCounter",
  sequenceCounterSchema
);
