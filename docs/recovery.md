# CampusOS Backup, Migration Recovery & Incident Playbook

## Database Backup Procedure

Create compressed custom-format PostgreSQL backups before any production migration and on a daily automated schedule:

```bash
pg_dump --format=custom --no-owner --no-privileges --dbname="$DATABASE_URL" --file="campusos_backup_$(date +%Y%m%d_%H%M%S).dump"
```

Store backup artifacts in encrypted, access-restricted storage outside the application host.

## Isolated Restore Verification

A backup is considered reliable only after verifying restoration into an isolated staging/recovery database:

```bash
createdb campusos_restore_verify
pg_restore --clean --if-exists --no-owner --no-privileges --dbname="campusos_restore_verify" campusos_backup_YYYYMMDD_HHMMSS.dump
```

After restoring:
1. Run `npx prisma migrate status` against `campusos_restore_verify` to confirm migration alignment.
2. Verify row counts across `User`, `Department`, `Event`, `Complaint`, and `AuditLog`.
3. Drop the temporary verification database (`dropdb campusos_restore_verify`) once validated.

## Migration Failure & Rollback Plan

- **Before release**: Always capture a fresh `pg_dump` snapshot and review generated SQL under `server/prisma/migrations/`.
- **If a migration fails mid-deploy**: Stop application rollout, inspect `_prisma_migrations`, restore the pre-migration snapshot into a clean database or resolve the failed migration explicitly with `prisma migrate resolve`, and re-verify health checks before restoring traffic.
