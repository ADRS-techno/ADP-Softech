export const openApiDocument = {
  openapi: "3.0.3",
  info: {
    title: "ADP Softech API",
    description: "REST API documentation for the ADP Softech recruitment platform.",
    version: "1.0.0",
  },
  servers: [{ url: "/", description: "Current server" }],
  tags: [
    { name: "System" },
    { name: "Authentication" },
    { name: "Jobs" },
    { name: "Candidates" },
    { name: "Applications" },
  ],
  paths: {
    "/api/health": {
      get: {
        tags: ["System"],
        summary: "Check backend health",
        operationId: "health",
        responses: {
          "200": {
            description: "Backend is healthy",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/HealthResponse" },
              },
            },
          },
        },
      },
    },
    "/api/auth/login": {
      post: {
        tags: ["Authentication"],
        summary: "Log in with email and password",
        operationId: "login",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/LoginRequest" },
              example: {
                email: "user@example.com",
                password: "your-password",
              },
            },
          },
        },
        responses: {
          "200": {
            description: "Login successful",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/LoginResponse" },
              },
            },
          },
          "400": {
            description: "Request validation failed",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ValidationError" },
              },
            },
          },
          "401": {
            description: "Invalid credentials or inactive account",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "429": {
            description: "Too many login attempts",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
          "500": {
            description: "Unexpected server error",
            content: {
              "application/json": {
                schema: { $ref: "#/components/schemas/ErrorResponse" },
              },
            },
          },
        },
      },
    },
    "/api/auth/logout": {
      post: {
        tags: ["Auth"],
        summary: "Clear the session cookie",
        responses: { "200": { description: "Logged out" } },
      },
    },
    "/api/auth/me": {
      get: {
        tags: ["Authentication"],
        summary: "Get the authenticated user",
        operationId: "getCurrentUser",
        security: [{ bearerAuth: [] }],
        responses: {
          "200": { description: "Authenticated user details" },
          "401": { description: "Missing or invalid bearer token" },
        },
      },
    },
    "/api/auth/create-recruiter": {
      post: {
        tags: ["Authentication"],
        summary: "Create a recruiter",
        operationId: "createRecruiter",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CreateRecruiterRequest" },
            },
          },
        },
        responses: {
          "201": { description: "Recruiter created" },
          "400": { description: "Invalid request" },
          "401": { description: "Unauthorized" },
          "409": { description: "Email already registered" },
        },
      },
    },
    "/api/jobs/public": {
      get: {
        tags: ["Jobs"],
        summary: "List published jobs",
        operationId: "getPublishedJobs",
        parameters: [
          { name: "page", in: "query", schema: { type: "integer", minimum: 1 } },
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1, maximum: 100 } },
          { name: "search", in: "query", schema: { type: "string" } },
          { name: "location", in: "query", schema: { type: "string" } },
          { name: "workMode", in: "query", schema: { type: "string", enum: ["remote", "hybrid", "onsite"] } },
        ],
        responses: {
          "200": { description: "Published jobs fetched successfully" },
          "400": { description: "Invalid query parameters" },
        },
      },
    },
    "/api/jobs/public/{jobId}": {
      get: {
        tags: ["Jobs"],
        summary: "Get a published job",
        operationId: "getPublishedJob",
        parameters: [
          {
            name: "jobId",
            in: "path",
            required: true,
            schema: { type: "string", pattern: "^ADP-JD-[0-9]+$" },
          },
        ],
        responses: {
          "200": { description: "Published job fetched successfully" },
          "404": { description: "Job not found" },
        },
      },
    },
    "/api/jobs/extract-jd": {
      post: {
        tags: ["Jobs"],
        summary: "Extract plain text from a PDF, DOC, or DOCX job description for form auto-fill",
        operationId: "extractJobDescriptionText",
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: {
                type: "object",
                required: ["file"],
                properties: {
                  file: { type: "string", format: "binary" },
                },
              },
            },
          },
        },
        responses: {
          "200": { description: "Job description text extracted successfully" },
          "400": { description: "Invalid or unreadable PDF/DOC/DOCX file" },
          "401": { description: "Missing or invalid bearer token" },
          "403": { description: "Missing jobs.create permission" },
          "413": { description: "File exceeds 10 MB limit" },
        },
      },
    },
    "/api/candidates": {
      post: {
        tags: ["Candidates"],
        summary: "Create a public candidate intake",
        operationId: "createCandidate",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/CandidateRequest" },
            },
          },
        },
        responses: {
          "201": { description: "Candidate intake created" },
          "400": { description: "Invalid candidate details" },
          "429": { description: "Too many requests" },
        },
      },
    },
    "/api/applications/verification": {
      post: {
        tags: ["Applications"],
        summary: "Request an application email verification code",
        operationId: "requestApplicationVerification",
        requestBody: {
          required: true,
          content: {
            "application/json": {
              schema: { $ref: "#/components/schemas/ApplicationVerificationRequest" },
            },
          },
        },
        responses: {
          "202": { description: "Verification request received; eligibility is not confirmed" },
          "400": { description: "Invalid request" },
          "429": { description: "Too many verification requests" },
        },
      },
    },
    "/api/applications": {
      post: {
        tags: ["Applications"],
        summary: "Submit an application",
        operationId: "createApplication",
        requestBody: {
          required: true,
          content: {
            "multipart/form-data": {
              schema: { $ref: "#/components/schemas/ApplicationRequest" },
            },
          },
        },
        responses: {
          "201": { description: "Application submitted" },
          "400": { description: "Invalid application data" },
          "429": { description: "Too many application submissions" },
        },
      },
      get: {
        tags: ["Applications"],
        summary: "List applications",
        operationId: "getApplications",
        security: [{ bearerAuth: [] }],
        parameters: [
          { name: "status", in: "query", schema: { type: "string" } },
          { name: "jobId", in: "query", schema: { type: "string", pattern: "^[a-fA-F0-9]{24}$" } },
          { name: "search", in: "query", schema: { type: "string" } },
          { name: "page", in: "query", schema: { type: "integer", minimum: 1 } },
          { name: "limit", in: "query", schema: { type: "integer", minimum: 1 } },
        ],
        responses: {
          "200": { description: "Applications fetched successfully" },
          "401": { description: "Missing or invalid bearer token" },
        },
      },
    },
  },
  components: {
    securitySchemes: {
      bearerAuth: {
        type: "http",
        scheme: "bearer",
        bearerFormat: "JWT",
      },
    },
    schemas: {
      HealthResponse: {
        type: "object",
        required: ["success", "status", "service", "timestamp"],
        properties: {
          success: { type: "boolean", example: true },
          status: { type: "string", example: "healthy" },
          service: { type: "string", example: "ADP-Softech Backend" },
          timestamp: { type: "string", format: "date-time" },
        },
      },
      LoginRequest: {
        type: "object",
        required: ["email", "password"],
        properties: {
          email: {
            type: "string",
            format: "email",
            description: "Account email address.",
          },
          password: {
            type: "string",
            minLength: 1,
            description: "Account password.",
          },
        },
      },
      LoginResponse: {
        type: "object",
        required: ["success", "message", "data"],
        properties: {
          success: { type: "boolean", example: true },
          message: { type: "string", example: "Login successful" },
          data: { $ref: "#/components/schemas/AuthSession" },
        },
      },
      AuthSession: {
        type: "object",
        required: ["token", "user"],
        properties: {
          token: {
            type: "string",
            description: "JWT bearer token for authenticated API requests.",
          },
          user: {
            type: "object",
            required: ["id", "name", "email", "role", "status"],
            properties: {
              id: { type: "string" },
              name: { type: "string" },
              email: { type: "string", format: "email" },
              role: { type: "string", enum: ["super_admin", "recruiter"] },
              roleId: { type: "string", nullable: true },
              status: { type: "string", enum: ["active", "inactive"] },
              lastLogin: { type: "string", format: "date-time" },
            },
          },
        },
      },
      ErrorResponse: {
        type: "object",
        required: ["success", "message"],
        properties: {
          success: { type: "boolean", example: false },
          message: { type: "string" },
        },
      },
      ValidationError: {
        allOf: [
          { $ref: "#/components/schemas/ErrorResponse" },
          {
            type: "object",
            required: ["errors"],
            properties: {
              errors: { type: "array", items: { type: "string" } },
            },
          },
        ],
      },
      CreateRecruiterRequest: {
        type: "object",
        required: ["name", "email", "password", "roleId"],
        properties: {
          name: { type: "string", minLength: 2, maxLength: 100 },
          email: { type: "string", format: "email" },
          password: { type: "string", minLength: 8, writeOnly: true },
          roleId: { type: "string", pattern: "^[a-fA-F0-9]{24}$" },
        },
      },
      CandidateRequest: {
        type: "object",
        required: [
          "fullName",
          "email",
          "mobileNumber",
          "consent",
          "clientSharingConsent",
        ],
        properties: {
          fullName: { type: "string" },
          email: { type: "string", format: "email" },
          mobileNumber: { type: "string" },
          consent: { type: "boolean", const: true },
          clientSharingConsent: { type: "boolean", const: true },
        },
      },
      ApplicationVerificationRequest: {
        type: "object",
        required: ["candidateId", "jobId"],
        properties: {
          candidateId: { type: "string", pattern: "^[a-fA-F0-9]{24}$" },
          jobId: { type: "string" },
        },
      },
      ApplicationRequest: {
        type: "object",
        required: ["candidateId", "jobId", "verificationCode", "resume"],
        properties: {
          candidateId: { type: "string", pattern: "^[a-fA-F0-9]{24}$" },
          jobId: { type: "string" },
          verificationCode: { type: "string", pattern: "^[0-9]{6}$" },
          resume: { type: "string", format: "binary" },
        },
      },
    },
  },
};
