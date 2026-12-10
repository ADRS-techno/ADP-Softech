import assert from "node:assert/strict";
import { before, describe, test } from "node:test";
import type { ParsedJobDescriptionResult } from "../src/services/jdParsing.service";
import {
  sampleDocxBuffer,
  sampleJdText,
  samplePdfBuffer,
} from "./jdTestFixtures";

type ParseJobDescription = typeof import("../src/services/jdParsing.service")["parseJobDescription"];
type JobDescriptionAiClient = import("../src/services/jdParsing.service")["JobDescriptionAiClient"];

let parseJobDescription: ParseJobDescription;

before(async () => {
  process.env.NODE_ENV = "test";
  process.env.JWT_SECRET = "job-parse-tests-only-secret";
  process.env.MONGODB_URI = "mongodb://127.0.0.1:27017/adp_softech_test";
  process.env.AI_PROVIDER = "none";

  ({ parseJobDescription } = await import("../src/services/jdParsing.service"));
});

const fileInput = (buffer: Buffer, originalname: string, mimetype: string) => ({
  buffer,
  originalname,
  mimetype,
  size: buffer.length,
});

const notConfigured: JobDescriptionAiClient = {
  isConfigured: () => false,
  extract: async () => {
    throw new Error("AI must not be called when it is not configured");
  },
};

const parse = (
  text: string,
  aiClient: JobDescriptionAiClient = notConfigured
): Promise<ParsedJobDescriptionResult> =>
  parseJobDescription({ text }, { aiClient });

describe("parseJobDescription pasted text", () => {
  test("extracts structured fields and preserves the original text", async () => {
    const result = await parse(sampleJdText);

    assert.equal(result.fields.jobTitle, "Senior Backend Engineer");
    assert.equal(result.fields.jobCode, "BE-1042");
    assert.equal(result.fields.department, "Platform Engineering");
    assert.equal(result.fields.employmentType, "Full-time");
    assert.equal(result.fields.experienceMin, 5);
    assert.equal(result.fields.experienceMax, 8);
    assert.equal(result.fields.location, "Pune, India");
    assert.equal(result.fields.salaryMin, 1_800_000);
    assert.equal(result.fields.salaryMax, 2_800_000);
    assert.equal(result.fields.currency, "INR");
    assert.ok(result.fields.skills.includes("Node.js"));
    assert.ok(result.fields.skills.includes("TypeScript"));
    assert.ok(result.fields.skills.includes("MongoDB"));
    assert.match(
      result.fields.responsibilities ?? "",
      /Design and build scalable Node\.js services/
    );
    assert.match(
      result.fields.requirements ?? "",
      /5\+ years of backend experience/
    );
    assert.equal(result.fields.companyName, "Acme Technologies");
    assert.equal(result.fields.numberOfOpenings, 3);

    assert.equal(result.rawJdText, sampleJdText);
    assert.equal(result.source, "paste");
    assert.equal(result.parsingStatus, "completed");
    assert.equal(result.fileName, null);
    assert.equal(result.mimeType, null);
    assert.equal(result.fileSize, null);
    assert.equal(result.aiUsed, false);
  });

  test("returns null and empty arrays for information that is missing", async () => {
    const result = await parse(
      "We are looking for a motivated individual to join our growing team."
    );

    assert.equal(result.fields.jobTitle, null);
    assert.equal(result.fields.jobCode, null);
    assert.equal(result.fields.department, null);
    assert.equal(result.fields.salaryMin, null);
    assert.equal(result.fields.salaryMax, null);
    assert.equal(result.fields.currency, null);
    assert.equal(result.fields.experienceMin, null);
    assert.equal(result.fields.experienceMax, null);
    assert.deepEqual(result.fields.skills, []);
    assert.ok(result.missingFields.includes("jobTitle"));
    assert.ok(result.missingFields.includes("skills"));
    assert.ok(result.warnings.length > 0);
  });

  test("rejects empty text with a 400 error", async () => {
    await assert.rejects(
      () => parse("   \n  "),
      (error: unknown) => {
        assert.equal((error as { statusCode?: number }).statusCode, 400);
        return true;
      }
    );
  });

  test("requires either text or a file", async () => {
    await assert.rejects(
      () => parseJobDescription({}, { aiClient: notConfigured }),
      (error: unknown) => {
        assert.equal((error as { statusCode?: number }).statusCode, 400);
        return true;
      }
    );
  });
});

describe("parseJobDescription AI provider", () => {
  test("uses AI fields when the provider is configured", async () => {
    const aiClient: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => ({
        jobTitle: "Staff Platform Engineer",
        skills: ["Rust", "Kubernetes"],
        location: "Remote",
      }),
    };

    const result = await parse("We are hiring immediately.", aiClient);

    assert.equal(result.aiUsed, true);
    assert.equal(result.fields.jobTitle, "Staff Platform Engineer");
    assert.deepEqual(result.fields.skills, ["Rust", "Kubernetes"]);
    assert.equal(result.fields.location, "Remote");
  });

  test("falls back to rule-based extraction when the AI call fails", async () => {
    const aiClient: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => {
        throw new Error("provider unavailable");
      },
    };

    const result = await parse(sampleJdText, aiClient);

    assert.equal(result.aiUsed, false);
    assert.equal(result.fields.jobTitle, "Senior Backend Engineer");
    assert.ok(
      result.warnings.some((warning) => /AI parsing failed/i.test(warning))
    );
  });

  test("warns when no AI provider is configured", async () => {
    const result = await parse(sampleJdText, notConfigured);

    assert.equal(result.aiUsed, false);
    assert.ok(
      result.warnings.some((warning) =>
        /AI parsing is not configured/i.test(warning)
      )
    );
  });

  test("never invents fields the AI leaves empty", async () => {
    const aiClient: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => ({
        jobTitle: "Data Engineer",
        skills: [],
      }),
    };

    const result = await parse("We are hiring immediately.", aiClient);

    assert.equal(result.fields.jobTitle, "Data Engineer");
    assert.deepEqual(result.fields.skills, []);
    assert.equal(result.fields.salaryMin, null);
    assert.equal(result.fields.education, null);
  });
});

describe("parseJobDescription uploaded files", () => {
  test("extracts fields from a PDF", async () => {
    const buffer = samplePdfBuffer();
    const result = await parseJobDescription(
      {
        file: fileInput(buffer, "backend-engineer.pdf", "application/pdf"),
      },
      { aiClient: notConfigured }
    );

    assert.equal(result.source, "upload");
    assert.equal(result.fileName, "backend-engineer.pdf");
    assert.equal(result.mimeType, "application/pdf");
    assert.equal(result.fileSize, buffer.length);
    assert.equal(result.fields.jobTitle, "Senior Backend Engineer");
    assert.equal(result.fields.location, "Pune, India");
    assert.equal(result.fields.experienceMin, 5);
    assert.equal(result.fields.experienceMax, 8);
    assert.equal(result.fields.salaryMin, 120_000);
    assert.equal(result.fields.salaryMax, 160_000);
    assert.equal(result.fields.currency, "USD");
  });

  test("extracts fields from a DOCX", async () => {
    const buffer = sampleDocxBuffer();
    const result = await parseJobDescription(
      {
        file: fileInput(
          buffer,
          "frontend-engineer.docx",
          "application/vnd.openxmlformats-officedocument.wordprocessingml.document"
        ),
      },
      { aiClient: notConfigured }
    );

    assert.equal(result.source, "upload");
    assert.equal(result.fields.jobTitle, "Senior Frontend Engineer");
    assert.equal(result.fields.location, "Bengaluru, India");
    assert.equal(result.fields.employmentType, "Full-time");
    assert.equal(result.fields.experienceMin, 4);
    assert.equal(result.fields.experienceMax, 6);
    assert.ok(result.fields.skills.includes("React.js"));
    assert.ok(result.fields.skills.includes("TypeScript"));
  });

  test("rejects an empty uploaded file with a 400 error", async () => {
    await assert.rejects(
      () =>
        parseJobDescription(
          {
            file: fileInput(Buffer.alloc(0), "empty.pdf", "application/pdf"),
          },
          { aiClient: notConfigured }
        ),
      (error: unknown) => {
        assert.equal((error as { statusCode?: number }).statusCode, 400);
        return true;
      }
    );
  });

  test("rejects a malformed PDF with a 400 error", async () => {
    await assert.rejects(
      () =>
        parseJobDescription(
          {
            file: fileInput(
              Buffer.from("%PDF-1.4\ntruncated"),
              "broken.pdf",
              "application/pdf"
            ),
          },
          { aiClient: notConfigured }
        ),
      (error: unknown) => {
        assert.equal((error as { statusCode?: number }).statusCode, 400);
        return true;
      }
    );
  });
});
