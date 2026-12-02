# Reports Page Authentication and API Diagnostic

**Date:** 2026-12-02  
**Route inspected:** `/admin/reports`

## Findings

### 1. Why the analytics dashboard is not rendering

The shared browser is in development preview mode but has no authenticated
session. The Reports component only starts report loading when
`isAuthenticated && !isVerifying` is true. In the inspected browser,
`localStorage` did not contain the `adp_softech_auth_session` entry, so the page
correctly rendered its sign-in prompt instead of requesting protected reports.

The page header also showed `Recruiter · Preview` and a `Sign in` action. This
is a preview state, not an authenticated Recruiter session.

### 2. Authentication/session detection

- The frontend reads the session from `localStorage` key
  `adp_softech_auth_session`.
- `useAuth` treats a session as authenticated only when it contains a token.
- Successful login stores the returned session using `setStoredSession`; a
  stored token is then checked through `GET /api/auth/me`.
- In the inspected browser, the session key was absent. Therefore the evidence
  does not indicate a failure to detect an existing session; there was no
  session to detect.

### 3. Reports API response

The backend is reachable, and the Reports routes are mounted at
`/api/reports` and `/api/reports/ats`. Unauthenticated probes returned:

- `GET /api/reports` → `401 Authentication token is required`
- `GET /api/reports/ats/distribution` → `401 Authentication token is required`

These are expected responses from protected routes. No successful authenticated
response was available, so this diagnostic cannot confirm report data contents.
Because the Reports component waits for authentication, its report requests
were not issued in the inspected browser.

### 4. Route guard

The route guard is not blocking the page in this development preview. Preview
mode allows the route to render; the Reports component then shows its
authentication fallback. Outside preview mode, the guard redirects
unauthenticated users to `/admin/login`.

## Conclusion

The current browser is unauthenticated. The sign-in prompt is expected, and no
evidence points to a Reports API outage or an incorrectly blocking route guard.
The requested dashboard and report endpoints are present, but authenticated
data retrieval could not be verified without a valid Admin session.

## Next verification

Sign in through `/admin/login` in the same browser, then reload `/admin/reports`.
With a valid session, the dashboard should issue its executive and ATS report
requests; candidate detail is requested after a candidate is selected, and
exports run on demand. If the authenticated page still fails, inspect the
resulting `/api/auth/me` and report endpoint status codes, especially
`403` responses for missing `reports.view` or `reports.export` permissions.
