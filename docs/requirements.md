# CampusOS Functional & Non-Functional Requirements

## Functional Modules (Implemented)

1. **Authentication & Verification**: Email/password login + Google OAuth server-side ID token verification, `PENDING_VERIFICATION` onboarding gate, admin approval/rejection/deactivation, and rotating `HttpOnly` cookie sessions.
2. **Profiles & Departments**: Student and faculty profiles with strict field-level edit permissions, magic-byte-validated profile image upload, department CRUD (`SUPER_ADMIN`), and department-scoped student directory.
3. **Announcements**: Draft → Submit → Approve/Reject → Publish → Archive lifecycle with multi-audience targeting (`ALL`, `STUDENTS`, `FACULTY`, `DEPARTMENT`, `ACADEMIC_YEAR`, `CLUB`), attachments, and audience isolation on every read.
4. **Events & QR Attendance**: Event approval workflow, eligibility evaluation, `SELECT ... FOR UPDATE` row-locked registration preventing overbooking and duplicates, waitlist auto-promotion, opaque-token QR check-in validation, and attendance-verified certificates.
5. **Clubs**: Club proposals, `SUPER_ADMIN` approval, coordinator assignment, strictly club-scoped management, membership applications/decisions, club positions, and leadership achievements.
6. **Lost & Found**: Privacy-safe item reports, rule-based possible match suggestions with explicit verification disclaimer, confidential claim review, handover resolution, and moderator takedowns.
7. **Complaints & Grievances**: `CONFIDENTIAL` and `ANONYMOUS_TO_DEPARTMENT` filing, authorization-gated evidence files, department routing, staff assignment, internal staff notes, controlled state transitions, and immutable `ComplaintStatusHistory`.
8. **Opportunities**: External `http`/`https` link validation, skill tagging, bookmarks, application status tracking, and transparent rule-based skill/department/interest recommendations.
9. **Notifications & Real-Time**: In-app notification history, category delivery preferences, and authenticated Socket.IO private rooms (`user:<userId>`).
10. **Achievements, Analytics & Governance**: Verified student portfolio with visibility toggles, live PostgreSQL role/department-scoped analytics, formula-safe CSV exports, and `SUPER_ADMIN` audit logs.

## First-Release Scope Boundaries (Blueprint Section 15.1)

Excluded by design from v1: native mobile apps, biometric/facial attendance, ML/AI recommendation models or chatbots, online payments, and full external ERP sync.
