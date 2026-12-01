import Job from "../models/Job";

const objectIdPattern = /^[a-f\d]{24}$/i;
const publicJobIdPattern = /^ADP-JD-\d+$/i;

export const isValidJobIdentifier = (value: string): boolean =>
  objectIdPattern.test(value) || publicJobIdPattern.test(value);

export const findJobByIdentifier = (value: string) =>
  objectIdPattern.test(value)
    ? Job.findById(value)
    : Job.findOne({ jobId: value.toUpperCase() });
