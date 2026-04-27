# Runbook: Deployment

## Purpose

Defines a safe baseline deployment process for the current architecture stage.

## Pre-Deployment Checklist

- `npm run build` passes
- `npm run lint` passes
- Required env vars are configured in target environment
- No secrets are present in git changes
- Refactoring phases do not remove existing business behavior

## Build and Release

1. Install dependencies:

```bash
npm install
```

2. Build:

```bash
npm run build
```

3. Start production server:

```bash
npm run start
```

## Environment Requirements

- Supabase URL + keys
- Azure app credentials
- Graph Excel drive/item/worksheet settings

## Post-Deployment Validation

- App root `/` loads
- Authentication flow works
- Purchasing read/write API routes respond
- Audit entries are still written
- No unexpected permission regressions

## Rollback Strategy (Current Baseline)

- Re-deploy last known good build/artifact
- Restore previous env snapshot if a secret/config changed
- Validate auth, purchasing and audit flows after rollback

