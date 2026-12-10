# CampusOS Role & Permission Matrix

Users hold one or more `UserRole` assignments, optionally scoped to a `departmentId` or `clubId`. Access is denied by default and enforced on the backend for every protected endpoint.

## Roles

- `STUDENT`
- `FACULTY`
- `CLUB_COORDINATOR`
- `DEPARTMENT_ADMIN`
- `SUPER_ADMIN`

## Scope Rules

- **Students**: Can access own private records (complaints, applications, registrations, notifications, portfolio) and public or targeted campus content matching their department/year/clubs.
- **Faculty**: Scoped to assigned department/courses and assigned complaints/events.
- **Club Coordinator**: Scoped strictly to assigned `clubId`(s); cannot mutate other clubs' profiles, applications, or events.
- **Department Administrator**: Scoped strictly to assigned `departmentId`; cannot read complaints or analytics outside their department.
- **Super Administrator**: Campus-wide governance; sensitive operations (role changes, approvals, account status changes) write to `AuditLog`.
