# CampusOS — Smart College Campus Management Platform

CampusOS is a centralized, role-aware digital campus platform connecting students, faculty members, club coordinators, department administrators, and super administrators through one web application backed by real PostgreSQL records and controlled workflows.

## Implemented Capabilities

- **Authentication & Verification**: Email/password (`bcryptjs`) + optional Google OAuth (`google-auth-library`) with `HttpOnly` JWT access cookies, rotating SHA-256 refresh tokens, Origin CSRF validation, rate limiting, `PENDING_VERIFICATION` onboarding gate, and admin verification approval.
- **Role-Aware Experience (`5` Roles)**: Dedicated navigation and backend RBAC + scope enforcement for `STUDENT`, `FACULTY`, `CLUB_COORDINATOR`, `DEPARTMENT_ADMIN`, and `SUPER_ADMIN` (multi-role support via `UserRole`).
- **Profiles & Departments**: Student and faculty profiles with strict field-level edit permissions, magic-byte-validated image upload, department CRUD, and department-scoped student directory.
- **Targeted Announcements**: Draft → Submit → Approve/Reject → Publish → Archive lifecycle with audience targeting (`ALL`, `STUDENTS`, `FACULTY`, `DEPARTMENT`, `ACADEMIC_YEAR`, `CLUB`), attachments, and notification delivery.
- **Events & QR Attendance**: Approval workflow, eligibility evaluation, `SELECT ... FOR UPDATE` row-locked transactional capacity enforcement, waitlist promotion, opaque-token QR check-in validation, and certificate issuance.
- **Clubs & Memberships**: Club creation/approval, coordinator assignment, strictly club-scoped management, membership applications/decisions, club roles, and achievements.
- **Lost & Found**: Privacy-safe item reporting, rule-based possible match suggestions with verification disclaimer, confidential claim review, handover resolution, and moderator takedowns.
- **Complaints & Grievances**: `CONFIDENTIAL` and `ANONYMOUS_TO_DEPARTMENT` reporting, gated evidence files, department routing, assignment, internal/public comments, controlled state transitions, and immutable `ComplaintStatusHistory`.
- **Opportunities**: Validated external links, skill tagging, bookmarks, application status tracking, and transparent rule-based recommendations.
- **Notifications & Real-Time**: In-app history, category preferences, and authenticated Socket.IO private rooms (`user:<userId>`).
- **Digital Portfolio, Analytics & Audit**: Verified student achievement portfolio with visibility toggles, live role/department-scoped PostgreSQL analytics, formula-safe CSV exports, and `SUPER_ADMIN` audit logs.

## Technology Stack

- **Frontend**: React 19, Vite, React Router, Tailwind CSS v4, Zod, Socket.IO Client, `qrcode`
- **Backend**: Node.js 20+, Express.js, Socket.IO, Zod, Helmet, Multer, `bcryptjs`, `google-auth-library`
- **Database**: PostgreSQL 18 + Prisma ORM (`6.19.3`)
- **Testing & Quality**: Vitest, Supertest, React Testing Library, ESLint, Prettier

## Repository Structure

```text
collegeOS/
├── client/          # React + Vite frontend (`src/`, `tests/`, `vite.config.js`)
├── server/          # Express modular monolith (`src/`, `prisma/`, `tests/`)
├── docs/            # Appendix B architecture, ERD, API, security, testing, deployment & recovery docs
├── docker-compose.yml
└── package.json     # Root development, format, lint, test, and build scripts
```

## Local Development Setup

### Prerequisites

- Node.js `v20+` (verified on `v24.21.0`)
- npm `10+`
- PostgreSQL `16–18` (verified with `postgresql-x64-18`)

### 1. Install Dependencies

```bash
npm install
npm install --prefix server
npm install --prefix client
```

### 2. Configure Environment Variables

Copy the example environment templates and set local PostgreSQL credentials and secrets:

- `server/.env.example` → `server/.env`
- `client/.env.example` → `client/.env`

### 3. Migrate & Seed Local Development Database

```bash
npm run prisma:generate --prefix server
npm run prisma:migrate:deploy --prefix server
npm run prisma:seed --prefix server
```

> `prisma/seed.js` seeds only roles, permissions, and sample departments for local development and refuses to run when `NODE_ENV=production`. For production RBAC initialization without sample departments, run `npm run prisma:bootstrap-rbac --prefix server`.

### 4. Run in Development Mode

```bash
npm run dev          # Starts Express API (:5000) and Vite frontend (:5173)
```

Or individually:

```bash
npm run dev:server   # Express API + Socket.IO on http://localhost:5000
npm run dev:client   # Vite dev server on http://localhost:5173
```

### 5. Quality Verification & Production Build

```bash
npm run format:check
npm run lint
npm test
npm run build
```

## User & Administrator Operations Guide

1. **New User Onboarding**: Users register or sign in via Google OAuth (`PENDING_VERIFICATION`), select Student/Faculty profile details on `/onboarding`, and wait at `/pending-verification` until approved.
2. **Initial Super Admin Promotion**: On a fresh database, register the designated institutional administrator account, verify its email/profile, and grant `ACTIVE` + `SUPER_ADMIN` in PostgreSQL/Prisma Studio or your controlled admin bootstrap step before opening registration to campus users.
3. **Ongoing Governance**: `SUPER_ADMIN` users create/manage departments, verify pending users, assign scoped `DEPARTMENT_ADMIN` / `CLUB_COORDINATOR` / `FACULTY` roles, oversee audit logs (`/admin/audit-logs`), and monitor campus analytics (`/admin/reports`).

## Documentation Index (`docs/`)

- [Functional & Non-Functional Requirements](docs/requirements.md)
- [System Architecture](docs/architecture.md)
- [Entity Relationship Diagram](docs/erd.md)
- [Role & Permission Matrix](docs/permissions.md)
- [REST API Contract](docs/api.md)
- [Security & Privacy Controls](docs/security.md)
- [Testing Strategy & Acceptance Criteria](docs/testing.md)
- [Deployment & Release Checklist](docs/deployment.md)
- [Backup & Migration Recovery Playbook](docs/recovery.md)
