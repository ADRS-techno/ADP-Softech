import assert from "node:assert/strict";
import { describe, test } from "node:test";
import JobDescription from "../src/models/JobDescription";
import {
  createJobDescriptionSchema,
  jobDescriptionAiExtractedFieldsSchema,
  updateJobDescriptionSchema,
} from "../src/validators/jobDescription.validator";

const validationMessage = (document: JobDescription): string => {
  const error = document.validateSync();
  assert.ok(error, "expected the model validation to fail");
  return error.message;
};

describe("JobDescription model", () => {
  test("accepts a raw JD with every extracted field missing", () => {
    const document = new JobDescription({
      rawJdText: "Senior Backend Engineer\nRemote\nNode.js",
    });

    assert.equal(document.validateSync(), undefined);
    assert.deepEqual(document.skills, []);
    assert.equal(document.source, "manual");
    assert.equal(document.parsingStatus, "pending");
  });

  test("keeps null and empty optional values without failing", () => {
    const document = new JobDescription({
      rawJdText: "JD",
      jobTitle: null,
      jobCode: null,
      department: "",
      employmentType: null,
      experienceMin: null,
      experienceMax: "",
      location: null,
      salaryMin: "",
      salaryMax: null,
      currency: "",
      skills: null,
      education: "",
      responsibilities: null,
      requirements: "",
      description: null,
      companyName: "",
      numberOfOpenings: null,
      benefits: "",
      rawJdFile: null,
    });

    assert.equal(document.validateSync(), undefined);
    assert.deepEqual(document.skills, []);
  });

  test("normalises skills and removes duplicates", () => {
    const document = new JobDescription({
      rawJdText: "JD",
      skills: [" Node.js ", "Node.js", "", "MongoDB"],
    });

    assert.deepEqual(document.skills, ["Node.js", "MongoDB"]);
  });

  test("rejects a missing or blank raw JD", () => {
    const missing = new JobDescription({});
    assert.match(validationMessage(missing), /rawJdText/);

    const blank = new JobDescription({ rawJdText: "   " });
    assert.match(validationMessage(blank), /Raw JD text cannot be empty/);
  });

  test("rejects reversed experience and salary ranges", () => {
    const experience = new JobDescription({
      rawJdText: "JD",
      experienceMin: 5,
      experienceMax: 3,
    });
    assert.match(
      validationMessage(experience),
      /experienceMax must be greater than or equal to experienceMin/
    );

    const salary = new JobDescription({
      rawJdText: "JD",
      salaryMin: 50000,
      salaryMax: 40000,
    });
    assert.match(
      validationMessage(salary),
      /salaryMax must be greater than or equal to salaryMin/
    );
  });

  test("accepts an uploaded file reference without text metadata", () => {
    const document = new JobDescription({
      rawJdText: "Extracted JD text",
      source: "upload",
      parsingStatus: "processing",
      rawJdFile: {
        storageKey: "job-descriptions/abc.pdf",
        originalFileName: "jd.pdf",
        fileSize: "",
        format: "pdf",
      },
    });

    assert.equal(document.validateSync(), undefined);
    assert.equal(document.rawJdFile?.storageKey, "job-descriptions/abc.pdf");
    assert.equal(document.rawJdFile?.fileSize, undefined);
  });

  test("preserves the raw JD text exactly", () => {
    const rawJdText = "  Title: Engineer\n\n  Requirements:\n- Node.js  ";
    const document = new JobDescription({ rawJdText });

    assert.equal(document.rawJdText, rawJdText);
  });
});

describe("JobDescription validation", () => {
  test("accepts partial AI extraction without inventing fields", () => {
    const parsed = jobDescriptionAiExtractedFieldsSchema.parse({
      jobTitle: "Backend Engineer",
      skills: ["Node.js", " Node.js ", ""],
    });

    assert.equal(parsed.jobTitle, "Backend Engineer");
    assert.deepEqual(parsed.skills, ["Node.js"]);
    assert.equal(parsed.department, undefined);
    assert.equal(parsed.experienceMin, undefined);
    assert.equal(parsed.location, undefined);
  });

  test("accepts missing optional fields on create", () => {
    const parsed = createJobDescriptionSchema.parse({
      rawJdText: "JD text",
      skills: null,
    });

    assert.equal(parsed.jobTitle, undefined);
    assert.deepEqual(parsed.skills, []);
  });

  test("clears blank numbers and coerces numeric strings", () => {
    const parsed = createJobDescriptionSchema.parse({
      rawJdText: "JD text",
      experienceMin: "",
      experienceMax: null,
      salaryMin: " ",
      salaryMax: "50000",
      numberOfOpenings: "",
    });

    assert.equal(parsed.experienceMin, undefined);
    assert.equal(parsed.experienceMax, null);
    assert.equal(parsed.salaryMin, undefined);
    assert.equal(parsed.salaryMax, 50000);
    assert.equal(parsed.numberOfOpenings, undefined);
  });

  test("normalises currency", () => {
    const parsed = createJobDescriptionSchema.parse({
      rawJdText: "JD",
      currency: " inr ",
    });

    assert.equal(parsed.currency, "INR");
  });

  test("rejects reversed ranges", () => {
    const experience = createJobDescriptionSchema.safeParse({
      rawJdText: "JD",
      experienceMin: 5,
      experienceMax: 2,
    });
    assert.equal(experience.success, false);

    const salary = createJobDescriptionSchema.safeParse({
      rawJdText: "JD",
      salaryMin: 100,
      salaryMax: 50,
    });
    assert.equal(salary.success, false);
  });

  test("accepts a partial update", () => {
    const parsed = updateJobDescriptionSchema.parse({ location: "Pune" });

    assert.equal(parsed.location, "Pune");
    assert.equal(parsed.jobTitle, undefined);
  });

  test("rejects an empty update", () => {
    assert.equal(updateJobDescriptionSchema.safeParse({}).success, false);
  });
});
