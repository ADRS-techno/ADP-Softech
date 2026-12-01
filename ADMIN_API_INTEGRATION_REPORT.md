# Admin API Integration Completion Report

Date: 1 December 2026

## Completed integrations

| Area | UI capability | Backend endpoint |
| --- | --- | --- |
| Jobs | List jobs | `GET /api/jobs` |
| Jobs | Create, edit, and delete jobs | `POST /api/jobs`, `PATCH /api/jobs/:id`, `DELETE /api/jobs/:id` |
| Jobs | Change job workflow and publication state | `PATCH /api/jobs/:id/status`, `PATCH /api/jobs/:id/publication` |
| Applications | List and search applications | `GET /api/applications` |
| Applications | View an application | `GET /api/applications/:id` |
| Applications | Change status with optional remarks | `PATCH /api/applications/:id/status` |
| Applications | View status history | `GET /api/application-status-history/:applicationId` |
| Recruiter notes | View and add notes on an application | `GET /api/application-notes/:applicationId`, `POST /api/application-notes` |

## Unsupported actions removed or disabled

- Application recruiter reassignment
- Client-submission tracking and feedback entry
- Interview scheduling, outcome, and feedback entry
- Local-only recruiter-note creation outside an application record

These actions were not connected because no matching backend APIs exist. Legacy note panels are now read-only and direct users to the API-backed application record.

## Implementation notes

- Application details load the application, recruiter notes, and status history from the API and show API failures with a retry action.
- Status updates and note creation provide pending states and surface backend error messages.
- The application-note client type now matches the backend response field (`recruiter`).

## Verification

- `npm run lint` passed.
- `npx tsc --noEmit` passed.
- `npm run build` passed.
- `git diff --check` passed.

No live API mutation was issued during verification.

## Second-phase completion (1 December 2026)

| Area | UI capability | Backend endpoint |
| --- | --- | --- |
| Roles | List, create, edit permissions, and delete custom roles | `GET/POST /api/roles`, `PATCH/DELETE /api/roles/:id` |
| Platform settings | Read and update supported organization settings | `GET/PATCH /api/super-admin/settings` |
| Website content | List, create, edit, publish/archive, and delete pages | `GET/POST /api/website-content`, `PATCH/DELETE /api/website-content/:id`, `PATCH /api/website-content/:id/status` |
| Audit logs | Paginated, filtered, read-only audit trail | `GET /api/super-admin/audit-logs` |
| Resumes | Candidate-scoped listing, upload, and download | `GET /api/resumes/:candidateId`, `POST /api/resumes/:candidateId/upload`, `GET /api/resumes/:candidateId/:resumeId/download` |
| Reports | Filtered metrics, job/recruiter reports, and CSV export | `GET /api/reports`, `GET /api/reports/export` |

Sample-only controls were removed: global resume browsing and exports, parsed-resume/ATS filters, website-content demo rows, audit-log XLSX export, platform email templates and unsupported governance options, and report charts not supplied by the reports API. Resume management now explicitly requires a candidate ID because the backend has no global resume-list endpoint.

Second-phase verification: `npx tsc --noEmit`, `npm run lint`, `npm run build`, and `git diff --check` passed. No live API mutation was issued during verification.
