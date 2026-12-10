# CampusOS Database Entity Relationship Diagram (ERD)

This diagram documents the relational data model implemented in `server/prisma/schema.prisma`.

```mermaid
erDiagram
  User ||--o| StudentProfile : has
  User ||--o| FacultyProfile : has
  User ||--o{ UserRole : holds
  Role ||--o{ UserRole : assigned_via
  Role ||--o{ RolePermission : grants
  Permission ||--o{ RolePermission : mapped_to
  Department ||--o{ StudentProfile : contains
  Department ||--o{ FacultyProfile : contains
  Department ||--o{ UserRole : scopes

  User ||--o{ Announcement : authors
  Announcement ||--o{ AnnouncementAudience : targets
  Announcement ||--o{ AnnouncementAttachment : attaches

  User ||--o{ Event : organizes
  Club ||--o{ ClubEvent : hosts
  Event ||--o{ ClubEvent : linked_to
  Event ||--o{ EventRegistration : accepts
  User ||--o{ EventRegistration : registers
  EventRegistration ||--o| EventAttendance : records
  Event ||--o{ EventCertificate : issues
  User ||--o{ EventCertificate : earns

  Club ||--o{ ClubMembership : has
  User ||--o{ ClubMembership : joins
  Club ||--o{ ClubPosition : defines

  User ||--o{ LostFoundItem : reports
  LostFoundItem ||--o{ LostFoundClaim : receives
  LostFoundItem ||--o{ LostFoundMatch : suggests

  User ||--o{ Complaint : submits
  Complaint ||--o{ ComplaintAssignment : routes_to
  Complaint ||--o{ ComplaintComment : discusses
  Complaint ||--o{ ComplaintStatusHistory : tracks

  User ||--o{ Opportunity : publishes
  Opportunity ||--o{ OpportunitySkill : requires
  Skill ||--o{ OpportunitySkill : tagged_in
  Opportunity ||--o{ StudentBookmark : bookmarked_by
  Opportunity ||--o{ StudentApplication : applied_to

  User ||--o{ Notification : receives
  User ||--o| NotificationPreference : configures
  User ||--o{ StudentAchievement : achieves
  User ||--o{ ActivityRecord : logs
  User ||--o{ AuditLog : triggers
  User ||--o{ FileMetadata : uploads
```

## Key Integrity Guarantees

- **Unique Identity**: `User.email`, `User.googleId`, `StudentProfile.studentIdentifier`, `FacultyProfile.employeeIdentifier`.
- **Duplicate Prevention**: Composite uniques on `(eventId, userId)` in `EventRegistration` and `EventCertificate`, `registrationId` in `EventAttendance`, `(clubId, userId)` in `ClubMembership`, `(opportunityId, userId)` in `StudentBookmark` and `StudentApplication`.
- **Auditability**: Append-only `ComplaintStatusHistory` and `AuditLog` tables preserve actor identity and timestamps in UTC.
