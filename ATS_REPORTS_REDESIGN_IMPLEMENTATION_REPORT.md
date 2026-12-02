# Recruitment Admin Reports and ATS Workflow Redesign Report

## Scope

Redesigned the existing Recruitment Admin Reports and ATS routes around the
Recruitment CRM workflow, using the current design system and existing backend
API contracts. No new pages or routes were created and no backend contracts
were changed.

## Dashboard sections

1. **Executive KPI dashboard** shows applications, candidates, jobs, ATS
   analyses, strong matches, and low matches from the executive and ATS report
   APIs.
2. **Hiring funnel** displays current application counts for the supported
   workflow statuses. The view explicitly identifies these as current-state
   counts, not cumulative stage conversions; rejected, on-hold, and
   client-rejected outcomes are listed separately.
3. **ATS distribution** visualizes the four configured score bands and their
   thresholds, with analysis counts and proportions.
4. **Job-wise ATS report** presents analysis counts, average score, and score
   band breakdowns in compact cards on smaller screens and a data table on
   wider screens.
5. **Skills report** groups matched, partial, and missing requirements with
   counts and pagination.
6. **Recruiter performance** shows recruiter-owned jobs, ATS analysis volume,
   and average match score. It does not invent conversion metrics absent from
   the API response.
7. **Candidate ATS report** loads a selected candidate's analysis history;
   candidates can be selected from recent ATS results or looked up by candidate
   record ID.
8. **Export center** supports ATS report selection, CSV/XLSX downloads, and the
   existing executive CSV export.

Date, job, recruiter, and client filters are applied where supported. The page
uses responsive card/table layouts, wrapping controls, and horizontally
scrollable report tabs for narrower viewports.

## ATS operations workflow

- **ATS KPI cards** show pending, processing, completed, and failed analysis
  counts from the existing results API.
- **ATS queue** previews recent pending and processing analyses, links each
  item to its detail view, and has loading, empty, and error states.
- **ATS results** retains the paginated, filterable analysis list, with export
  controls for the supported distribution, jobs, skills, and recruiter
  reports.
- **Analysis detail** presents the overall score, score band, confidence,
  category scores, requirement evidence, processing state, and failure
  information where returned by the API.
- **History timeline** shows available prior runs for an application.
- **Recruiter assessment and notes** support editing the shortlist/review/reject
  decision, optional score and reason, and adding notes. Existing assessment
  values populate the form.
- **Analyze, retry, and reprocess** actions are exposed according to state:
  start when no analysis exists, retry a failed analysis, and reprocess a
  non-pending analysis. Pending and processing items show their current state
  rather than offering conflicting actions.

## API integration

The Reports page connects to every requested reporting endpoint:

- `GET /api/reports`
- `GET /api/reports/export`
- `GET /api/reports/ats/distribution`
- `GET /api/reports/ats/jobs`
- `GET /api/reports/ats/skills`
- `GET /api/reports/ats/recruiters`
- `GET /api/reports/ats/candidates/:candidateId`
- `GET /api/reports/ats/export`

The ATS operations and detail views use the existing endpoints:

- `GET /api/ats/results` (status, job, date filters, and pagination)
- `GET /api/ats/applications/:applicationId`
- `GET /api/ats/applications/:applicationId/history`
- `POST /api/ats/applications/:applicationId/analyze`
- `POST /api/ats/applications/:applicationId/retry`
- `POST /api/ats/applications/:applicationId/reprocess`
- `POST /api/ats/applications/:applicationId/notes`
- `POST /api/ats/analysis/:analysisId/override`

Request and response types are defined in the frontend workflow types. Candidate
IDs are URL-encoded in the request path; validation and report access remain
enforced by the backend.

## Backend constraints

- The candidate picker is populated from up to 100 ATS results. Direct candidate
  record ID entry covers candidates outside that list; a candidate must have
  ATS activity in the requested scope.
- ATS distribution and job/recruiter reports represent the latest completed
  analysis per application, per backend behavior.
- Queue status counts are scoped by the selected job and date filters because
  the results endpoint does not support recruiter or client filtering.
- Report access requires `reports.view`; exporting ATS data requires
  `reports.export`.
- ATS report exports request at most 1,000 rows, within the backend limit.
- Report APIs remain protected; live report data requires a valid Recruitment
  Admin session.

## Validation

- `npx tsc --noEmit --project frontend/tsconfig.json` — passed.
- Targeted ESLint on the changed Reports and ATS files — passed.
- `npm run build --workspace adp-softech-frontend` — passed, including the
  existing `/admin/reports` route.
- `git diff --check` — passed.
- The production build generated the existing `/admin/ats` and
  `/admin/ats/[applicationId]` routes.
- Authenticated API data rendering was not browser-tested in this turn; it
  requires a valid Recruitment Admin session.

## Result

The existing Reports page is an API-backed recruitment analytics dashboard,
and the ATS module now follows an operational queue-to-review workflow with
existing analysis, history, assessment, notes, retry, and reprocess APIs.
Known backend reporting limitations are documented above; no new API contract
was introduced.
