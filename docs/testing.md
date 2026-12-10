# CampusOS Testing Strategy & Acceptance Verification

## Test Commands

Run from repository root (`d:\Projects\collegeOS`):

```bash
npm run format:check
npm run lint
npm test
npm run build
```

Individual test suites:

- **Backend (`server/tests/`)**: `npm test --prefix server` (Vitest + Supertest against PostgreSQL via Prisma; runs sequentially via `fileParallelism: false` in `server/vitest.config.js`).
- **Frontend (`client/tests/`)**: `npm test --prefix client` (Vitest + React Testing Library + jsdom).

## Critical Acceptance Scenarios (Blueprint Section 13.2)

| Scenario | Verified In |
| :--- | :--- |
| 1. Student cannot access administrator routes or APIs | `auth.integration.test.js`, `phase6.integration.test.js`, `phase14.integration.test.js` |
| 2. Club coordinator cannot modify an unrelated club | `auth.integration.test.js`, `phase9.integration.test.js` |
| 3. Department admin cannot read complaints outside scope | `phase11.integration.test.js` |
| 4. Student cannot register twice for the same event | `db.integration.test.js`, `phase8.integration.test.js` |
| 5. Capacity never exceeded under concurrent registrations | `phase8.integration.test.js` (5 parallel requests on `capacity: 2`) |
| 6. QR check-in cannot be reused for duplicate attendance | `phase8.integration.test.js` |
| 7. Announcement visible only to intended audience | `phase7.integration.test.js` |
| 8. Complaint identity & evidence visible only to authorized users | `phase11.integration.test.js` |
| 9. Student sees only own private applications, notifications, complaints | `phase11`, `phase12`, `phase13` integration tests |
| 10. Dashboard/analytics counts match underlying DB records | `phase14.integration.test.js` |
| 11. Backup & restore procedure | Documented in `docs/recovery.md` |
