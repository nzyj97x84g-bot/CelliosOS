# Runbook: Backup and Restore

## Scope

Current system uses:

- Supabase (auth/profile and related tables)
- SharePoint Excel via Microsoft Graph (operational purchasing sheets)

## Backup Baseline

### Supabase

- Schedule regular database backups (at least daily).
- Ensure backups include role/profile related tables.
- Keep retention according to compliance requirements.

### SharePoint Excel

- Keep version history enabled for workbook.
- Create periodic snapshots/exports of purchasing workbook.
- Protect access to backup copies under least privilege.

## Restore Baseline

1. Identify restore point timestamp.
2. Restore Supabase dataset from backup.
3. Restore Excel workbook version/snapshot if needed.
4. Re-run smoke checks:
   - auth login
   - purchasing read
   - purchasing write
   - audit visibility

## Integrity Validation

- Compare key row counts before/after restore.
- Validate latest purchasing records and audit consistency.
- Confirm permission profiles still align to expected roles.

## Notes

This runbook is intentionally operational baseline.  
Automated backup/restore orchestration can be introduced in later phases.

