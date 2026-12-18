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

  test("does not take greetings or Exp lines as the title (WhatsApp-style JD)", async () => {
    const result = await parse(
      [
        "*Good Morning Team*",
        "",
        "*Exp:* 6yrs+",
        "*Looking for roles of GenAI engineers with LLM experience*",
        "Skills: Python, LangChain, OpenAI",
        "Location: Bangalore",
      ].join("\n")
    );

    assert.match(result.fields.jobTitle ?? "", /GenAI/i);
    assert.equal(result.fields.experienceMin, 6);
    assert.equal(result.fields.experienceMax, null);
    assert.equal(result.fields.location, "Bangalore");
    assert.ok(result.fields.skills.includes("Python"));
    assert.ok(result.fields.skills.includes("LangChain"));
    assert.ok(!/good morning/i.test(result.fields.description ?? ""));
  });

  test("preserves comma titles and reads 7+ years experience", async () => {
    const result = await parse(
      [
        "Role: Qualified CA, Netsuite Finance Consultant",
        "Experience: 7+ years",
        "Location: Remote",
        "Skills: NetSuite, Finance",
      ].join("\n")
    );

    assert.equal(
      result.fields.jobTitle,
      "Qualified CA, Netsuite Finance Consultant"
    );
    assert.equal(result.fields.experienceMin, 7);
    assert.equal(result.fields.location, "Remote");
  });

  test("does not mistake Mumbai for an MBA education and keeps Node.js intact", async () => {
    const result = await parse(
      [
        "Job Title: QA Engineer",
        "Exp: 3-6 Years",
        "Location - Mumbai",
        "Skills: Node.js, React, Selenium",
        "",
        "Requirements:",
        "- 5+ years backend experience",
      ].join("\n")
    );

    assert.equal(result.fields.jobTitle, "QA Engineer");
    assert.equal(result.fields.education, null);
    assert.ok(result.fields.skills.includes("Node.js"));
    assert.ok(!result.fields.skills.includes("Node"));
    assert.ok(
      !result.fields.skills.some((skill) => /years/i.test(skill)),
      `unexpected junk skills: ${result.fields.skills.join(", ")}`
    );
  });

  test("strips greetings and metadata from description text", async () => {
    const result = await parse(
      [
        "Job Title: React Developer",
        "Exp: 3-5 years",
        "Budget: 80K PM",
        "Location: Remote",
        "",
        "**About the role**",
        "Good morning team, welcome aboard.",
        "We build dashboards for enterprise customers.",
        "Thanks,",
        "HR Team",
      ].join("\n")
    );

    assert.equal(result.fields.jobTitle, "React Developer");
    assert.match(result.fields.description ?? "", /We build dashboards/);
    assert.ok(!/good morning|budget|thanks/i.test(result.fields.description ?? ""));
  });

  test("falls back to the full text as description for unstructured JDs", async () => {
    const result = await parse(
      "We are hiring for a Data Engineer role in Chennai. Candidates need 3-7 years experience with Spark, Kafka and Python."
    );

    assert.match(result.fields.description ?? "", /Data Engineer/);
    assert.equal(result.fields.experienceMin, 3);
    assert.equal(result.fields.experienceMax, 7);
  });

  test("deployment type: onsite for city locations, remote/hybrid when stated", async () => {
    const onsite = await parse(
      [
        "Job Title: QA Engineer",
        "Deployment Type: Onsite",
        "Location: Bangalore",
        "Exp: 3-5 years",
      ].join("\n")
    );
    assert.equal(onsite.fields.workMode, "onsite");

    const cityOnly = await parse(
      [
        "Job Title: QA Engineer",
        "Location: Pune, India",
        "Exp: 3-5 years",
      ].join("\n")
    );
    assert.equal(cityOnly.fields.workMode, "onsite");

    const remote = await parse(
      [
        "Job Title: QA Engineer",
        "Work Mode: Remote",
        "Location: India",
      ].join("\n")
    );
    assert.equal(remote.fields.workMode, "remote");

    const hybrid = await parse("Job Title: QA Engineer\nLocation: Hybrid - Hyderabad");
    assert.equal(hybrid.fields.workMode, "hybrid");
  });

  test("title at the END of the JD goes to jobTitle, not description", async () => {
    const labeled = await parse(
      [
        "We are looking for an engineer to build dashboards.",
        "Responsibilities:",
        "- Build React applications",
        "Requirements:",
        "- 4+ years experience",
        "Location: Pune",
        "Role: Senior React Developer",
      ].join("\n")
    );
    assert.equal(labeled.fields.jobTitle, "Senior React Developer");
    assert.ok(
      !(labeled.fields.description ?? "").includes("Senior React Developer"),
      "title must not be repeated in description"
    );
    assert.equal(labeled.fields.experienceMin, 4);

    const bare = await parse(
      [
        "Looking for an engineer for our platform team.",
        "Responsibilities:",
        "Build scalable APIs for enterprise customers across the globe.",
        "Requirements:",
        "5+ years of backend experience is required for this role.",
        "Location: Remote",
        "",
        "Senior React Developer",
      ].join("\n")
    );
    assert.equal(bare.fields.jobTitle, "Senior React Developer");
    assert.ok(
      !(bare.fields.description ?? "").includes("Senior React Developer"),
      "bare end title must not stay in description"
    );
    assert.equal(bare.fields.workMode, "remote");
  });

  test("metadata and heading lines are never taken as the title", async () => {
    const result = await parse(
      [
        "Deployment Type: Onsite",
        "Engagement: Contract",
        "Domain: FinTech (Mandatory)",
        "Contract duration: 6-12 months",
        "",
        "Senior Big Data Engineer - Cryptography",
        "",
        "Key Responsibilities",
        "Build scalable data pipelines for enterprise customers.",
        "Location: Noida, India",
        "Skills: Spark, Kafka",
      ].join("\n")
    );

    assert.equal(
      result.fields.jobTitle,
      "Senior Big Data Engineer - Cryptography"
    );
    assert.equal(result.fields.workMode, "onsite");
    assert.equal(result.fields.location, "Noida, India");
    assert.ok(!(result.fields.description ?? "").includes("Deployment Type"));
    assert.ok(!(result.fields.description ?? "").includes("Engagement:"));

    const wfoHybrid = await parse(
      "Job Title: Technical Lead / AWS Architect\nLocation: Chennai, Bangalore, Hyderabad, Pune (WFO/Hybrid)"
    );
    assert.equal(wfoHybrid.fields.workMode, "hybrid");
  });

  test("skill/section headings and start-date lines are never taken as the title", async () => {
    const withRealTitle = await parse(
      [
        "Mandatory Skills",
        "Required Skills",
        "Preferred Skills",
        "Start Date: Early December 2026",
        "– AI Engineer (AWS, Claude & FinTech)",
        "Location: Remote",
        "Good to Have",
        "Nice to Have",
      ].join("\n")
    );
    assert.equal(
      withRealTitle.fields.jobTitle,
      "AI Engineer (AWS, Claude & FinTech)"
    );

    const withoutTitle = await parse(
      [
        "Mandatory Skills",
        "Strong hands-on experience in Golang and React/TypeScript.",
        "Good to Have:",
        "LLM Integration Patterns.",
        "Location: HYDERABAD",
      ].join("\n")
    );
    assert.equal(withoutTitle.fields.jobTitle, "Full Stack Engineer");

    const backendKeyRequirement = await parse(
      [
        "Mandatory Skills:",
        "Strong hands-on experience in Golang and React/TypeScript.",
        "Key Requirement: Looking for strong backend-focused engineers with hands-on Golang, React, AWS and PostgreSQL experience.",
        "Location: HYDERABAD",
      ].join("\n")
    );
    assert.equal(backendKeyRequirement.fields.jobTitle, "Backend Engineer");

    const jdPrefix = await parse(
      [
        "Job Description-Senior Full Stack Engineer (Contract), ERP / EDI",
        "Location: Hyderabad / Hybrid",
        "Nice to Have",
      ].join("\n")
    );
    assert.equal(
      jdPrefix.fields.jobTitle,
      "Senior Full Stack Engineer (Contract), ERP / EDI"
    );

    const proseRole = await parse(
      [
        "Frontend: Angular, TypeScript, HTML, SCSS.",
        "Overview We’re looking for a Senior Fullstack Developer to own application development end to end.",
        "Leadership & Soft Skills",
        "Stakeholder and client expectation management",
        "Nice to Have (Should Have)",
        "Giving constructive feedback and following up on performance",
      ].join("\n")
    );
    assert.equal(proseRole.fields.jobTitle, "Senior Fullstack Developer");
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
  test("uses AI fields when AI is configured and available", async () => {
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

  test("falls back to rule-based when AI fails", async () => {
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

  test("uses rule-based when AI is not configured", async () => {
    const result = await parse(sampleJdText, notConfigured);

    assert.equal(result.aiUsed, false);
    assert.equal(result.fields.jobTitle, "Senior Backend Engineer");
    assert.ok(
      result.warnings.some((warning) =>
        /AI parsing is not configured/i.test(warning)
      )
    );
  });

  test("sanitizes junk AI titles down to only the job title", async () => {
    const aiClient: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => ({
        jobTitle:
          "Job Title: Good morning Team Senior React Developer - 5+ years - Remote | Exp: 5 years Bangalore",
        skills: ["React"],
      }),
    };

    const result = await parse(sampleJdText, aiClient);

    assert.equal(result.fields.jobTitle, "Senior React Developer");
  });

  test("normalizes spacing in AI titles like (Angular + NestJS +Ionic)", async () => {
    const aiClient: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => ({
        jobTitle: "Sr. Fullstack Developer (Angular + NestJS +Ionic)",
        skills: ["Angular", "NestJS", "Ionic"],
      }),
    };

    const result = await parse(sampleJdText, aiClient);

    assert.equal(
      result.fields.jobTitle,
      "Sr. Fullstack Developer (Angular + NestJS + Ionic)"
    );
  });

  test("city location overrides a guessed hybrid workMode with onsite", async () => {
    const hybridGuess: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => ({
        jobTitle: "QA Engineer",
        location: "Bangalore",
        workMode: "hybrid",
        skills: ["Selenium"],
      }),
    };
    const cityResult = await parse("We are hiring a QA Engineer.", hybridGuess);
    assert.equal(cityResult.fields.workMode, "onsite");

    const explicitHybrid: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => ({
        jobTitle: "QA Engineer",
        location: "Hybrid - Hyderabad",
        workMode: "hybrid",
        skills: ["Selenium"],
      }),
    };
    const hybridResult = await parse("We are hiring a QA Engineer.", explicitHybrid);
    assert.equal(hybridResult.fields.workMode, "hybrid");

    const aiRemote: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => ({
        jobTitle: "QA Engineer",
        location: "Bangalore",
        workMode: "remote",
        skills: ["Selenium"],
      }),
    };
    const remoteResult = await parse("We are hiring a QA Engineer.", aiRemote);
    assert.equal(remoteResult.fields.workMode, "remote");
  });

  test("falls back to the rule-based title when the AI title is only a greeting", async () => {
    const aiClient: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => ({
        jobTitle: "Good Morning",
        skills: ["Rust"],
      }),
    };

    const result = await parse(sampleJdText, aiClient);

    assert.equal(result.fields.jobTitle, "Senior Backend Engineer");
  });

  test("removes the title line from AI description text", async () => {
    const aiClient: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => ({
        jobTitle: "Senior React Developer",
        description: "Senior React Developer\nWe build dashboards.",
        skills: ["React"],
      }),
    };

    const result = await parse(sampleJdText, aiClient);

    assert.equal(result.fields.jobTitle, "Senior React Developer");
    assert.equal(result.fields.description, "We build dashboards.");
  });

  test("falls back to rules when AI returns no fields at all", async () => {
    const aiClient: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => ({ skills: [] }),
    };

    const result = await parse(sampleJdText, aiClient);

    assert.equal(result.aiUsed, false);
    assert.equal(result.fields.jobTitle, "Senior Backend Engineer");
    assert.ok(
      result.warnings.some((warning) => /returned no fields/i.test(warning))
    );
  });

  test("rejects metadata/heading AI titles and cuts dangling fragments", async () => {
    const headingTitle: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => ({
        jobTitle: "Key Responsibilities",
        location: "** HYDERABAD.",
        skills: ["React"],
      }),
    };
    const headingResult = await parse(sampleJdText, headingTitle);
    // Heading rejected -> rule-based title used; location cleaned.
    assert.equal(headingResult.fields.jobTitle, "Senior Backend Engineer");
    assert.equal(headingResult.fields.location, "HYDERABAD");

    const fragmentTitle: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => ({
        jobTitle: "Java Full Stack Developer (Angular) , you will be",
        skills: ["Java"],
      }),
    };
    const fragmentResult = await parse(sampleJdText, fragmentTitle);
    assert.equal(
      fragmentResult.fields.jobTitle,
      "Java Full Stack Developer (Angular)"
    );

    const deploymentTitle: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => ({
        jobTitle: "Deployment Type: Onsite",
        skills: ["Spark"],
      }),
    };
    const deploymentResult = await parse(sampleJdText, deploymentTitle);
    assert.equal(deploymentResult.fields.jobTitle, "Senior Backend Engineer");

    for (const badAiTitle of [
      "Mandatory Skills",
      "Required Skills",
      "Preferred Skills",
      "Nice to Have",
      "Good to Have",
      "Start Date: Early December 2026",
    ]) {
      const badClient: JobDescriptionAiClient = {
        isConfigured: () => true,
        extract: async () => ({
          jobTitle: badAiTitle,
          skills: ["Python"],
        }),
      };
      const fallbackResult = await parse(sampleJdText, badClient);
      assert.equal(fallbackResult.fields.jobTitle, "Senior Backend Engineer");
    }
  });

  test("AI placement is authoritative when AI succeeds (no rule filling)", async () => {
    const aiClient: JobDescriptionAiClient = {
      isConfigured: () => true,
      extract: async () => ({
        jobTitle: "Senior Backend Engineer (AI)",
        skills: ["Python", "Django"],
        location: "Bangalore",
      }),
    };

    const result = await parse(sampleJdText, aiClient);

    // AI fields are used exactly as placed by the AI.
    assert.equal(result.fields.jobTitle, "Senior Backend Engineer (AI)");
    assert.deepEqual(result.fields.skills, ["Python", "Django"]);
    assert.equal(result.fields.location, "Bangalore");
    // Fields the AI left empty stay empty — rules do not fill them in.
    assert.equal(result.fields.description, null);
    assert.equal(result.fields.department, null);
    assert.equal(result.fields.companyName, null);
    // Exception: employmentType is filled from explicit JD wording.
    assert.equal(result.fields.employmentType, "Full-time");
  });
});

describe("Job model title validation", () => {
  test("allows Sr. abbreviations but rejects full sentences", async () => {
    const { default: Job } = await import("../src/models/Job");
    const path = Job.schema.path("jobTitle") as unknown as {
      validators: Array<{
        message?: string;
        validator: (value: string) => boolean;
      }>;
    };
    const rule = path.validators.find((v) =>
      /full sentence/.test(v.message ?? "")
    );
    assert.ok(rule, "expected a full-sentence title validator");

    assert.equal(rule.validator("Sr. OT Exstream Developer"), true);
    assert.equal(
      rule.validator("Sr. Fullstack Developer (Angular + NestJS +Ionic)"),
      true
    );
    assert.equal(rule.validator("Jr. Data Analyst"), true);
    assert.equal(rule.validator("We build APIs. Looking for engineers"), false);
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
