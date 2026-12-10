# CampusOS Authentication, Authorization & Security Controls

## Authentication

- **Password Authentication**: Passwords are hashed with `bcryptjs` (12 rounds). Login responses avoid account enumeration by performing a dummy hash check when no user is found and returning a consistent `401 INVALID_CREDENTIALS` message.
- **Google OAuth**: ID tokens are verified server-side via `google-auth-library` (`verifyIdToken` checking signature, issuer, audience, expiry, and `email_verified === true`). Client-supplied email fields are ignored.
- **Sessions & Cookies**:
  - `campusos_access`: Short-lived JWT stored in an `HttpOnly`, `SameSite=Lax`, `Secure` (in production) cookie scoped to `/api/v1`.
  - `campusos_refresh`: Opaque rotating token stored as a SHA-256 hash in PostgreSQL `RefreshToken`, scoped to `/api/v1/auth`. Reuse of a revoked refresh token immediately revokes all active sessions for that user and logs `REFRESH_TOKEN_REUSE_DETECTED` to `AuditLog`.
- **CSRF & Rate Limiting**: Origin header verification (`verifyOriginCsrf`) on state-changing requests plus `express-rate-limit` on `/api/v1/auth/*` endpoints.

## Authorization & Account Lifecycle

- **Account States**: `PENDING_VERIFICATION`, `ACTIVE`, `DISABLED`, `REJECTED`. Pending accounts can view `/auth/me` and complete onboarding, while active-only operations require `ACTIVE`.
- **RBAC + Scope Enforcement**: `authenticate` + `requireActiveAccount` + `requirePermission(code, resolveScope)` enforce both role permissions and `departmentId` / `clubId` ownership on the backend.
- **Audit Logging**: Registration, user status changes, role assignments, password resets, and token reuse incidents are recorded in `AuditLog`.
