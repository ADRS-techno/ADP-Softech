# Regression Audit Report

**Audit date:** 2 December 2026  
**Repository state audited:** branch `web`, HEAD `58a3cda`; included the 14 modified, uncommitted files present in the working tree.  
**Scope:** Recruitment Admin and Super Admin modules listed in the request, their frontend/backend wiring, route inventory, repository history, and available requirements documentation. No application code was changed.

## Executive summary

The main previously completed admin workflows remain present and are wired to backend APIs: authentication, dashboards, jobs, applications/status/history/notes, roles, supported platform settings, website content, audit logs, reports, and candidate-scoped resume operations. This is implementation-level evidence; a live deployment/API session was not available to verify real data and mutations end to end.

The clearest feature gaps are in the adjacent Candidate and ATS areas: their admin interfaces still use sample records and local-only actions even though the backend exposes candidate-independent ATS APIs and client-submission APIs. Some controls are explicitly described as demo-only or unsupported. The repository does **not** contain the BRD/Requirements Document, so formal requirement-by-requirement and route-conformance judgments cannot be made from this checkout.

## A. Features still present and working

“Present and working” below means that routes, UI implementation, and API wiring are present and compile; it does not mean they were exercised against a live backend.

| Module | Current evidence/status |
|---|---|
| Login | `/admin/login` and `/super-admin/login` use the shared login UI and `POST /api/auth/login`; the service stores the returned session. Authentication is not fully complete; see section B. |
| Admin dashboard | `/admin/dashboard` loads dashboard/job data through frontend services; backend mounts `/api/dashboard`. |
| Super Admin dashboard | `/super-admin/dashboard` loads dashboard and recruiter/client data through services. |
| Users management | `/super-admin/users` uses recruiter APIs for listing, creation, editing, status changes, and password reset controls. |
| Jobs management and detail | `/admin/jobs` and `/admin/jobs/[jobId]` use job APIs for list/create/edit/delete, status/publication changes, and detail data. |
| Applications management and detail | `/admin/applications` and `/admin/applications/[applicationId]` use APIs for list/search, detail, status changes, notes, status history, and resume download. |
| Recruiter notes | Application-linked notes use `GET/POST /api/application-notes`; the application detail reloads the record after writes. |
| Roles | `/super-admin/roles` calls role CRUD APIs. |
| Platform settings | `/super-admin/settings` reads/updates fields supported by the system-settings API. Unsupported settings are disclosed in the UI. |
| Website content | `/super-admin/website-content` calls list/create/update/status/delete APIs. |
| Audit logs | `/super-admin/audit-logs` uses the paginated, filtered audit-log API and is read-only. |
| Reports | `/admin/reports` calls reports APIs and provides CSV export. |
| Resume upload/download | `/admin/resumes` and application detail use candidate-scoped listing/upload/download APIs; the UI requires a candidate context. |

These integrations are documented in [ADMIN_API_INTEGRATION_REPORT.md](./ADMIN_API_INTEGRATION_REPORT.md) and corroborated by the current frontend services/components and backend route mounts.

## B. Features removed, partially removed, or still demo-only

### Confirmed gaps

1. **Candidate management is sample-only.** `CandidateManagementView` filters/exports `candidateManagementRecords`; `CandidateDetailView` reads static candidate/application/resume records. Candidate status changes, duplicate resolution, and interview scheduling only mutate component state and display demo messages. Backend `candidate.routes.ts` only exposes public candidate intake; there is no admin candidate list/detail/update API in the mounted routes.
2. **ATS report list/detail are sample-only.** `AtsReportsManagementView` reads `atsReportRecords` from frontend constants. `AtsReportDetailView` uses static records and changes retry status, match-band overrides, and notes locally. No frontend ATS API service is present.
3. **ATS settings are not persisted.** `/super-admin/ats-settings` validates and previews local values; it does not call the backend. The backend does expose `GET/PATCH /api/ats/config`.
4. **Client submission tracking is not integrated into application detail.** The earlier integration report says it was removed for lack of an API. The current backend now mounts create/list/update client-submission routes under `/api/applications/:id/client-submissions`, but the application detail UI has no calls to them.
5. **Authentication controls exceed the implemented contract.** The super-admin MFA field is optional/demo-only and its value is not sent by `loginWithCredentials`; the backend auth router has no MFA endpoint. “Forgot password?” only shows a not-connected message, and the “Remember me” checkbox does not change session persistence. These controls should either be implemented against approved backend flows or removed/clearly marked unavailable.

### Previously removed controls that are not regressions by themselves

The integration report records removal/disablement of recruiter reassignment, interview outcome/feedback entry, global resume browsing/export, unsupported platform settings, demo website rows, and unsupported report/ATS controls. Candidate-scoped resume handling is consistent with the currently available resume API. Interview scheduling still has no matching backend route. Client-submission actions merit re-evaluation because the backend now has corresponding routes.

## C. Files deleted, moved, or replaced

- **Deleted:** none detected in the current working tree.
- **Renamed/moved:** none detected in the current working tree or the inspected frontend history.
- **Replaced:** no file-level replacement could be established. The worktree reports modifications, not deletions/renames.
- **Modified, uncommitted files included in this audit:** `README.md`; `frontend/app/admin/resumes/[resumeId]/page.tsx`; `frontend/app/super-admin/page.tsx`; `frontend/components/admin/application-detail-view.tsx`; `frontend/components/admin/applications-management-view.tsx`; `frontend/components/admin/job-detail-view.tsx`; `frontend/components/admin/jobs-management-view.tsx`; `frontend/components/admin/resume-management-view.tsx`; `frontend/components/admin/resume-preview-view.tsx`; `frontend/components/auth/portal-route-guard.tsx`; `frontend/services/admin-management.service.ts`; `frontend/services/api-client.ts`; `frontend/services/applications.service.ts`; `frontend/types/api.ts`.

The presence of these uncommitted changes means the audit describes the current worktree, not only committed `HEAD`.

## D. Integrations lost or missing

| Integration | Finding |
|---|---|
| Core admin APIs | No loss found in the baseline integrations listed in section A. Their current UI/service calls remain present. |
| Candidate admin data | Missing: frontend candidate management is disconnected from a backend admin CRUD/list API; current screens use constants/local state. |
| ATS configuration and reports | Missing: backend routes exist (`/api/ats/config`, `/api/ats/results`, `/api/ats/applications/...`, `/api/reports/ats/...`), but ATS screens/settings do not call them. |
| Client submissions | Missing frontend integration despite backend create/list/update routes currently being mounted. |
| Interviews | No backend integration found; interview scheduling/outcome controls remain local demo state. |
| Password reset and MFA | No matching flows are mounted in the backend auth router; the UI is not connected. |
| Resume global listing | Deliberately unavailable: the API is candidate-scoped. Do not restore global browsing unless an approved backend endpoint is added. |

## E. Routes and requirements-document alignment

The BRD/Requirements Document was not found in the repository: the only Markdown documents are `README.md`, `ADMIN_API_INTEGRATION_REPORT.md`, and agent instruction files. Consequently, **no route can be conclusively labeled non-conforming to the BRD**.

The current Next.js build generated the documented route families, including:

- Admin: `/admin/login`, `/admin/dashboard`, `/admin/jobs`, `/admin/jobs/[jobId]`, `/admin/applications`, `/admin/applications/[applicationId]`, `/admin/candidates`, `/admin/candidates/[candidateId]`, `/admin/resumes`, `/admin/resumes/[resumeId]`, `/admin/ats`, `/admin/ats/[applicationId]`, `/admin/reports`.
- Super Admin: `/super-admin/login`, `/super-admin/dashboard`, `/super-admin/users`, `/super-admin/roles`, `/super-admin/settings`, `/super-admin/website-content`, `/super-admin/ats-settings`, `/super-admin/audit-logs`.

These match the route inventory in the README at a high level. The README also states that all route pages are MVP placeholders; that is stale/inconsistent with the present API-backed implementations. Exact path, role, and workflow matching still requires the BRD.

## F. Current module completion status

| Module | Status | Notes |
|---|---|---|
| Login | Partial | Password login connected; MFA, reset-password, and remember-me behavior are not connected. |
| Admin Dashboard | Integrated; runtime unverified | API-backed UI exists. |
| Super Admin Dashboard | Integrated; runtime unverified | API-backed UI exists. |
| Users Management | Integrated; runtime unverified | CRUD/status/reset controls call backend services. |
| Jobs Management | Integrated; runtime unverified | CRUD and status/publication paths are wired. |
| Job Detail | Integrated; runtime unverified | API-backed; live API behavior not exercised. |
| Applications Management | Integrated; runtime unverified | Search/list and status changes are wired. |
| Application Detail | Mostly integrated | Detail, history, notes, and resume download are wired; client submissions are absent from UI. |
| Recruiter Notes | Integrated; runtime unverified | Application-linked backend API is used. |
| Roles | Integrated; runtime unverified | CRUD API is used. |
| Platform Settings | Partial | Only backend-supported fields persist; other settings are intentionally not offered as live controls. |
| Website Content | Integrated; runtime unverified | CRUD/status API is used. |
| Audit Logs | Integrated; runtime unverified | Read-only API and filters are used. |
| Reports | Integrated; runtime unverified | Reports API/CSV export are used; ATS reports are separate and remain sample-only. |
| Resume Upload/Download | Integrated, candidate-scoped | Not a global resume browser/export; backend API requires candidate ID. |
| Candidate Management | Demo/partial | Static data, local-only actions and exports; no admin candidate list/detail/update integration. |
| ATS Reports | Demo/partial | Static fixture list/detail; retry, override, notes, and exports do not persist via backend. |
| ATS Settings | Demo/partial | Local validation/preview only despite backend config endpoints. |
| Client Submissions | Backend available, frontend missing | Current API routes exist; application detail does not call them. |
| Interview workflow | Incomplete | UI state only; no backend routes found. |

## G. Exact work required to restore/complete missing functionality

1. **Obtain and add the authoritative BRD/Requirements Document** (or provide its current location) and map every requirement to a route, UI action, API, and test. Until then, route compliance remains unverified.
2. **Candidate management:** add authenticated backend list/detail/update endpoints with role scoping and validation; add frontend API service; replace fixture-backed candidate list/detail with API data; persist status/duplicate actions; remove or API-back CSV/XLSX exports; add route-level tests.
3. **ATS:** add frontend service methods for config, result listing/detail/history, analysis/retry/reprocess, override, notes, and ATS report endpoints; replace constant-driven ATS views; persist configuration and human review actions; align filters/exports with backend response schemas; add API/UI tests.
4. **Client submissions:** integrate the existing create/list/update routes in application detail, including submission history and feedback/status updates; test authorization and reload/error states.
5. **Interviews:** if required by the BRD, define and implement backend persistence/endpoints, then replace local scheduling/outcome state. Otherwise remove the live-looking controls and label any preview as a demo.
6. **Authentication:** confirm approved MFA/reset-password/remember-me requirements. Implement compatible backend and frontend flows, or remove unsupported controls and claims. Do not treat the current optional MFA field as protection.
7. **Correct documentation:** update README’s “all route pages are MVP placeholders” statement to distinguish implemented, partial, and preview-only areas.
8. **Restore a reliable backend test baseline:** make the API test environment provide an isolated MongoDB/test double, then reconcile failing assertions/fixtures with current validation and upload/email contracts. Re-run the complete backend suite before claiming end-to-end completion.

## Validation performed

- Frontend `npm run lint`: passed with 0 errors and 3 unused-variable warnings in `frontend/components/public/resume-submission-form.tsx`.
- Frontend `npx tsc --noEmit`: passed.
- Frontend `npm run build`: passed; generated the route inventory listed above.
- Backend `npm run typecheck`: passed.
- Backend `npm test`: failed, 14 passed / 13 failed. Output included MongoDB `auditlogs.insertOne()` buffering timeouts and API tests receiving 500s; other failing assertions included candidate intake, missing resume upload, and SMTP failure expectations. Because the test run did not have a working database and some fixtures/assertions do not match current endpoint behavior, this run does not establish which failures are code regressions. Re-run with the project’s intended test database/configuration and reconcile the non-database assertion failures.
- `git diff --check`: passed.

## Evidence references

- [README.md](./README.md) — route inventory, preview-mode notes, stale placeholder statement, and dashboard/API behavior.
- [ADMIN_API_INTEGRATION_REPORT.md](./ADMIN_API_INTEGRATION_REPORT.md) — prior integration status and controls previously removed.
- [frontend/constants/routes.ts](./frontend/constants/routes.ts) — centralized route definitions.
- [frontend/components/admin/candidate-management-view.tsx](./frontend/components/admin/candidate-management-view.tsx) and [frontend/components/admin/candidate-detail-view.tsx](./frontend/components/admin/candidate-detail-view.tsx) — fixture-backed candidate UI and local-only actions.
- [frontend/components/admin/ats-reports-management-view.tsx](./frontend/components/admin/ats-reports-management-view.tsx), [frontend/components/admin/ats-report-detail-view.tsx](./frontend/components/admin/ats-report-detail-view.tsx), and [frontend/components/super-admin/ats-settings-form.tsx](./frontend/components/super-admin/ats-settings-form.tsx) — fixture/local-preview ATS behavior.
- [backend/src/routes/ats.routes.ts](./backend/src/routes/ats.routes.ts) and [backend/src/routes/atsReports.routes.ts](./backend/src/routes/atsReports.routes.ts) — available ATS endpoints.
- [backend/src/routes/application.routes.ts](./backend/src/routes/application.routes.ts) — mounted client-submission endpoints.
- [backend/src/routes/auth.routes.ts](./backend/src/routes/auth.routes.ts) — currently mounted authentication routes.
- [frontend/components/admin/application-detail-view.tsx](./frontend/components/admin/application-detail-view.tsx) and [frontend/services/applications.service.ts](./frontend/services/applications.service.ts) — current application detail/status/history/notes API wiring.
