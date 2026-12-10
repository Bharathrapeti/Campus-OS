# CampusOS API Contract (`/api/v1`)

All endpoints return a consistent JSON envelope:

- Success: `{ "success": true, "data": ..., "meta": ... }`
- Error: `{ "success": false, "error": { "code": "...", "message": "...", "fieldErrors": ... } }`

## Implemented Endpoints (Phases 2–6)

- **Health**:
  - `GET /api/v1/health` — Returns service health status, environment, and UTC ISO timestamp.
  - `GET /api/v1/health/db` — Verifies live PostgreSQL connectivity via Prisma.
- **Auth (`/api/v1/auth`)**:
  - `POST /api/v1/auth/register` — Register a new `PENDING_VERIFICATION` account with email + password and set `HttpOnly` auth cookies.
  - `POST /api/v1/auth/login` — Authenticate with email + password and set rotated `HttpOnly` cookies.
  - `POST /api/v1/auth/google` — Verify Google ID token server-side and issue session cookies.
  - `POST /api/v1/auth/refresh` — Rotate `campusos_refresh` token and detect token reuse.
  - `POST /api/v1/auth/logout` — Revoke current refresh token and clear cookies.
  - `GET /api/v1/auth/me` — Return sanitized profile, roles, permissions, and onboarding status.
  - `POST /api/v1/auth/forgot-password` / `POST /api/v1/auth/reset-password` — Non-enumerating password reset flow.
- **Users, Profiles & Departments (`/api/v1/users`, `/api/v1/departments`, `/api/v1/files`)**:
  - `GET /api/v1/departments` — List active departments (`?includeInactive=true` requires admin).
  - `POST /api/v1/departments` & `PATCH /api/v1/departments/:id` — Create, edit, or deactivate departments (`SUPER_ADMIN` only, audited).
  - `GET /api/v1/users/me` — Fetch own user + student/faculty profile.
  - `PATCH /api/v1/users/me` — Edit permitted self fields (`name`, `bio`, `interests`, `skills`, `officeLocation`); restricted fields rejected.
  - `POST /api/v1/users/me/avatar` — Upload PNG/JPEG/WebP avatar (`<= 2 MB`, magic-byte validated, saved to `FileMetadata`).
  - `GET /api/v1/files/avatars/:filename` — Serve uploaded avatars with `X-Content-Type-Options: nosniff`.
  - `POST /api/v1/users/me/onboarding` — Submit student or faculty onboarding details.
  - `GET /api/v1/users/students` — Authorized student directory (`SUPER_ADMIN` or department-scoped `FACULTY` / `DEPARTMENT_ADMIN`).
  - `GET /api/v1/users` — List users (`SUPER_ADMIN` campus-wide or `DEPARTMENT_ADMIN` strictly scoped to assigned department).
  - `PATCH /api/v1/users/:id/status` — Approve, reject, or disable users (`SUPER_ADMIN` or department-scoped `DEPARTMENT_ADMIN`), audited in `AuditLog`.
  - `PUT /api/v1/users/:id/roles` — Assign/update scoped `UserRole` records (`SUPER_ADMIN` only), audited in `AuditLog`.
- **Announcements (`/api/v1/announcements`)**:
  - `GET /api/v1/announcements` — List announcements (`feed` enforces audience & active window; `mine` lists author items; `pending` lists scoped approval queue; `all` for `SUPER_ADMIN`).
  - `GET /api/v1/announcements/:id` — Retrieve announcement only if user matches intended audience or holds author/approver scope.
  - `POST /api/v1/announcements` & `PATCH /api/v1/announcements/:id` — Create/edit drafts with audience rules (`ALL`, `STUDENTS`, `FACULTY`, `DEPARTMENT`, `ACADEMIC_YEAR`, `CLUB`).
  - `POST /api/v1/announcements/:id/attachments` — Attach PNG/JPEG/WebP/PDF (`<= 5 MB`) to drafts.
  - `POST /api/v1/announcements/:id/{submit,approve,reject,publish,archive}` — Controlled state transitions with `AuditLog` and targeted in-app `Notification` dispatch.
- **Events & QR Attendance (`/api/v1/events`)**:
  - `GET /api/v1/events` & `GET /api/v1/events/:id` — Discover published events with server-computed eligibility and capacity, or manage/review events (`mine`, `pending`, `all`).
  - `GET /api/v1/events/my/registrations` — Authenticated user's active registrations, opaque QR check-in tokens, attendance status, and earned certificates.
  - `POST /api/v1/events`, `PATCH /api/v1/events/:id`, `POST /api/v1/events/:id/{poster,submit,approve,reject,cancel}` — Event lifecycle and department/club scope governance.
  - `POST /api/v1/events/:id/register` & `DELETE /api/v1/events/:id/register` — Row-locked (`FOR UPDATE`) transactional registration preventing duplicate registration and capacity overbooking, with automatic waitlist promotion.
  - `GET /api/v1/events/:id/registrations`, `POST /api/v1/events/:id/check-in`, `POST /api/v1/events/:id/certificates` — Authorized organizer roster, server-side QR token/time-window/duplicate check-in validation, and attendance-verified certificate + `StudentAchievement` issuance.
- **Clubs (`/api/v1/clubs`)**:
  - `GET /api/v1/clubs` & `GET /api/v1/clubs/:id` — Discover active clubs or inspect coordinator/pending clubs.
  - `POST /api/v1/clubs`, `POST /api/v1/clubs/:id/approve`, `PATCH /api/v1/clubs/:id`, `POST /api/v1/clubs/:id/coordinators` — Club creation/approval, coordinator assignment, and strictly club-scoped profile updates.
  - `POST /api/v1/clubs/:id/positions`, `POST /api/v1/clubs/:id/applications`, `GET /api/v1/clubs/:id/applications`, `POST /api/v1/clubs/:id/applications/:applicationId/decision`, `GET /api/v1/clubs/:id/members`, `PATCH /api/v1/clubs/:id/members/:membershipId` — Membership applications, coordinator decisions, club positions, and verified leadership achievements.
- **Lost & Found (`/api/v1/lost-found`)**:
  - `GET /api/v1/lost-found`, `POST /api/v1/lost-found`, `GET /api/v1/lost-found/:id`, `POST /api/v1/lost-found/:id/image` — Privacy-safe lost/found listings (reporter emails omitted publicly) and magic-byte-validated photo uploads.
  - `GET /api/v1/lost-found/:id/matches` — Rule-based possible match suggestions (category, keywords, location, date proximity) with explicit verification disclaimer.
  - `POST /api/v1/lost-found/:id/claims`, `POST /api/v1/lost-found/:id/claims/:claimId/decision`, `POST /api/v1/lost-found/:id/resolve`, `PATCH /api/v1/lost-found/:id/moderate` — Confidential claim review, handover resolution, and moderator takedowns.
- **Complaints (`/api/v1/complaints`)**:
  - `POST /api/v1/complaints`, `GET /api/v1/complaints`, `GET /api/v1/complaints/:id` — Confidential and `ANONYMOUS_TO_DEPARTMENT` grievance submission and strictly scoped retrieval (reporter, assigned staff, department-scoped admin, or `SUPER_ADMIN`).
  - `POST /api/v1/complaints/:id/evidence` & `GET /api/v1/complaints/:id/evidence` — Authorized-only evidence upload and protected download (never served via public `/files`).
  - `POST /api/v1/complaints/:id/assign`, `POST /api/v1/complaints/:id/comments`, `PATCH /api/v1/complaints/:id/status` — Routing, internal staff notes (hidden from reporters), controlled status transitions, and immutable `ComplaintStatusHistory`.
- **Opportunities (`/api/v1/opportunities`)**:
  - `GET /api/v1/opportunities` & `GET /api/v1/opportunities/:id` — Search, filter, and explainable rule-based recommendations (`scope=recommended`) with department eligibility enforcement.
  - `POST /api/v1/opportunities`, `PATCH /api/v1/opportunities/:id`, `POST /api/v1/opportunities/:id/{submit,approve,reject}` — Publisher & approver workflows with `http`/`https` URL validation.
  - `POST /api/v1/opportunities/:id/bookmark`, `POST /api/v1/opportunities/:id/applications`, `PATCH /api/v1/opportunities/:id/applications/me` — Personal bookmarks and application status tracking.
- **Notifications & Real-Time (`/api/v1/notifications`, `/api/v1/notification-preferences`, Socket.IO)**:
  - `GET /api/v1/notifications`, `PATCH /api/v1/notifications/:id/read`, `POST /api/v1/notifications/read-all` — Personal notification history, unread count, and owner-restricted read updates.
  - `GET /api/v1/notification-preferences` & `PATCH /api/v1/notification-preferences` — Delivery preference toggles.
  - Socket.IO gateway authenticates `campusos_access` cookie on handshake and isolates each client strictly inside `user:<userId>`.

## Planned Endpoints (Phase 14)

- **Auth**: `/api/v1/auth/google`, `/api/v1/auth/login`, `/api/v1/auth/logout`, `/api/v1/auth/me`, `/api/v1/auth/refresh`, `/api/v1/auth/forgot-password`, `/api/v1/auth/reset-password`
- **Users & Departments**: `/api/v1/users/me`, `/api/v1/users/me/onboarding`, `/api/v1/users`, `/api/v1/users/:id/status`, `/api/v1/users/:id/roles`, `/api/v1/departments`
- **Announcements**: `/api/v1/announcements`, `/api/v1/announcements/:id/{submit,approve,reject,publish}`
- **Events & QR**: `/api/v1/events`, `/api/v1/events/:id/{approve,register,registrations,check-in,certificates}`
- **Clubs**: `/api/v1/clubs`, `/api/v1/clubs/:id/{coordinators,applications}`
- **Lost & Found**: `/api/v1/lost-found`, `/api/v1/lost-found/:id/{matches,claims,resolve}`
- **Complaints**: `/api/v1/complaints`, `/api/v1/complaints/:id/{assign,comments,status}`
- **Opportunities**: `/api/v1/opportunities`, `/api/v1/opportunities/:id/{bookmark,applications}`
- **Notifications**: `/api/v1/notifications`, `/api/v1/notifications/{read-all,:id/read}`, `/api/v1/notification-preferences`
- **Achievements & Admin**: `/api/v1/achievements/me`, `/api/v1/admin/analytics/overview`, `/api/v1/admin/reports/{events,complaints}`, `/api/v1/admin/audit-logs`
