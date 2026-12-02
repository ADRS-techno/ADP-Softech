# Admin Functionality Integration and Gap Report

## Scope and evidence

This report covers Recruitment Admin and Super Admin only. Public Website and completed modules (Jobs, Applications, Users, Reports, Roles, Settings, Website Content, and Audit Logs) were not intentionally changed. Candidate profile and interview demo components were left unchanged because the backend does not expose the candidate-administration contracts needed to replace their sample data safely.

The ADP Softech BRD/Requirements Document was not present in the workspace during this review. Accordingly, the status below is based on the requested scope, current frontend behavior, and backend routes/validators. BRD-specific acceptance criteria still need to be cross-checked when that document is available.

## Current status

| Area | Status | What is present |
|---|---|---|
| Candidate Management | **Blocked — admin API missing** | Admin list/detail/filter/export/profile actions still use sample frontend records. The only candidate route is public intake (`POST /api/candidates`). |
| ATS Reports | **Integrated, with API limits** | Live analysis results, supported filters, distribution, API exports, analysis history/detail, recruiter notes, retry/reprocess, and recruiter assessment override. |
| ATS Settings | **Integrated, with API limits** | Live load/save for six scoring weights and three score-band thresholds. Two settings shown in the legacy UI are absent from the backend contract and cannot be persisted. |
| Client Submission Workflow | **Integrated** | A new Admin workflow can select an application, submit its linked resume version, view submission history, and update status/feedback. The backend enforces consent, resume-version validity, and duplicate-submission checks. |
| MFA | **Blocked — authentication API missing** | Login accepts email/password only. No enrollment, challenge, or OTP verification flow exists. The login UI's optional MFA code is demo-only. |
| Self-service password reset | **Blocked — authentication API missing** | No forgot-password or reset-token confirmation routes exist. Super Admin-issued recruiter password reset is already available and is not the same capability. |

## Integrations completed

### ATS Reports

- The Admin ATS page now reads live ATS distribution and result data instead of sample records.
- Results support the backend's job, match-band, processing-status, date-range, and pagination filters.
- The report view uses existing ATS export APIs and supports distribution/jobs/skills/recruiters reports in CSV or XLSX.
- The analysis detail route now loads application analysis and history from the API, and exposes the existing notes, retry/reprocess, and recruiter assessment endpoints.
- The old sample-only ATS report list/detail components were removed after confirming there were no remaining imports.

Backend routes used:

- `/api/ats/config`, `/api/ats/results`
- `/api/ats/applications/:applicationId`, `/history`, `/notes`, `/retry`, `/reprocess`
- `/api/ats/analysis/:analysisId/override`
- `/api/reports/ats/distribution`, `/jobs`, `/skills`, `/recruiters`, `/candidates/:candidateId`, `/export`

**Known ATS limitation:** result filtering does not accept a candidate ID or candidate search term. Candidate identity is displayed, and a candidate report/export endpoint exists, but candidate-based filtering of the ATS results list requires an API contract change.

### ATS Settings

The Super Admin ATS Settings page now reads and saves the values accepted by `PATCH /api/ats/config`: six weights and three score thresholds. The form validates the weight total and threshold ordering before submission.

The backend schema does not accept the legacy settings `minimumReviewScore` or `manualFallbackOnFailure`; the UI explicitly identifies them as unavailable rather than implying they were saved. Extending these settings requires coordinated backend model, validator, controller, and persistence changes.

### Client Submission Workflow

A new Recruitment Admin page is available at `/admin/client-submissions`. It uses:

- `POST /api/applications/:id/client-submissions`
- `GET /api/applications/:id/client-submissions`
- `PATCH /api/applications/client-submissions/:submissionId`

The workflow uses existing application data to select candidates and shows submission history, client, resume version, recruiter, status, and feedback. Backend validation and transaction rules enforce sharing consent, a valid linked resume version, duplicate prevention, status history, and related application status updates.

## Backend blockers and exact work required

### 1. Candidate Management API

`backend/src/routes/candidate.routes.ts` currently exposes only `POST /api/candidates` for public candidate registration. No authenticated Admin list, detail, update, or duplicate-resolution API is present. The Admin candidate list and detail pages still use static records, including local-only duplicate actions.

Add and authorize the following contracts before replacing sample UI data:

1. `GET /api/candidates` — Admin/Recruiter list with server pagination and the filters needed by the screen: search, skills, experience, location, status, applied-date range, and duplicate flag. Return the candidate summary fields and pagination totals used by the list.
2. `GET /api/candidates/:candidateId` — Admin/Recruiter candidate profile, including linked applications, current resume/version, status, skills, contact details, and duplicate metadata required by the detail screen.
3. `PATCH /api/candidates/:candidateId` — update supported candidate profile/status fields with validation and audit/status history as applicable.
4. `POST /api/candidates/:candidateId/duplicate-resolution` — record an explicit `keep_separate` or `merge` resolution; merge must identify the canonical candidate and define how linked applications, resumes, and history are retained.
5. If candidate-scoped recruiter notes remain a requirement, add authenticated `GET`/`POST /api/candidates/:candidateId/notes` contracts or specify the existing application-note contract to use. Do not silently treat application notes as candidate notes.

Once these contracts exist, integrate candidate search/filter/pagination and export against server results, load candidate detail and related records from the API, persist profile/status changes, and make duplicate actions durable. Until then, implementing frontend API calls would require inventing unsupported backend behavior.

### 2. MFA

`POST /api/auth/login` currently validates only email and password and issues the existing login flow. There are no MFA routes. The optional code displayed by the login screen is not verified by the backend.

Add an agreed MFA contract, at minimum:

- MFA enrollment/start and enrollment-confirmation endpoints (including secure secret provisioning and OTP verification).
- A login response for enrolled users that returns an MFA-required challenge instead of a normal authenticated session.
- `POST /api/auth/mfa/verify` (or equivalent) to verify the challenge and issue the authenticated session.
- Recovery/disable flows and one-time recovery-code policy if required by the BRD.

Update the login validator/controller and frontend only after the backend's challenge/session contract and enrollment policy are defined.

### 3. Self-service password reset

No public password-reset request or token-confirmation endpoint is mounted under `/api/auth`. The existing Super Admin endpoint `PATCH /api/users/recruiters/:id/reset-password` is an administrator-initiated password change, not a self-service recovery flow.

Add:

- `POST /api/auth/password-reset/request` — accept an email and deliver a time-limited, single-use reset token without exposing whether the account exists.
- `POST /api/auth/password-reset/confirm` — validate the token and password policy, update the password, invalidate the token, and revoke affected sessions as defined by policy.

Then add the corresponding Admin/Super Admin login recovery UI. Do not change the existing Users-management reset behavior as part of this work.

### 4. ATS API contract extensions

- Add `minimumReviewScore` and `manualFallbackOnFailure` to the ATS configuration model, validation, GET/PATCH controller contract, and persistence if these are required settings.
- Add `candidateId` and/or a documented candidate-search query to `GET /api/ats/results` if the report list must filter by candidate.

## File change summary

Added:

- `frontend/types/admin-workflows.ts`
- `frontend/services/ats.service.ts`
- `frontend/services/client-submissions.service.ts`
- `frontend/components/admin/ats-reports-live-view.tsx`
- `frontend/components/admin/ats-report-live-detail-view.tsx`
- `frontend/components/admin/client-submission-management-view.tsx`
- `frontend/components/super-admin/ats-settings-live-form.tsx`
- `frontend/app/admin/client-submissions/page.tsx`

Updated:

- ATS Admin route and distribution component to use live report APIs.
- Super Admin ATS Settings route to use the live configuration form.
- Admin navigation and route constants to expose Client Submissions.
- The client-submission view to support client-company labels, and ATS detail actions to retain unsaved form input after API failures.

Deleted obsolete sample-only ATS views:

- `frontend/components/admin/ats-reports-management-view.tsx`
- `frontend/components/admin/ats-report-detail-view.tsx`
- `frontend/components/super-admin/ats-settings-form.tsx`

No candidate-management API was fabricated, and no Public Website or completed-module implementation was intentionally changed.

## Validation

- `frontend`: `npx tsc --noEmit` — passed.
- `frontend`: `npm run lint` — passed with three existing warnings in `components/public/resume-submission-form.tsx`; no lint errors remain.
- `frontend`: `npm run build` — passed on the final tree.
- `git diff --check` — passed. Git reported line-ending normalization warnings for pre-existing modified files.
- No API contract test script was found in the repository root. Runtime API probes were not run because they require a configured backend and credentials.
