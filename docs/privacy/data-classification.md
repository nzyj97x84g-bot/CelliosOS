# Data Classification (DSGVO)

## Purpose

This document defines the baseline data-classification model for CelliosOS.  
It supports privacy-by-design decisions in module development, exports and AI-context filtering.

## Data Classes

- `public`: information safe for unrestricted internal display
- `internal`: internal operational data with standard access controls
- `confidential`: restricted business data requiring explicit access checks
- `personal`: personal data that can identify a person
- `sensitive_personal`: special-category or high-risk personal data
- `financial`: sensitive financial information
- `strategic`: strategic planning and management-sensitive data

## Baseline Rules

- Every new entity field must be classified before production usage.
- Personal and sensitive fields must never bypass server-side permission checks.
- AI context must not include `sensitive_personal`, `financial` or `strategic` data by default.
- Exports and anonymization flows must use the same field classification sources.

## Initial Entity Coverage

- `purchasing`: baseline classification in `src/core/privacy/dataClassification.ts`
- `user_profiles`: baseline classification in `src/core/privacy/dataClassification.ts`

## Extension Workflow

When a new module/entity is added:

1. define entity field classes in core/module classification map
2. define retention policy for the entity
3. verify export/anonymization compatibility
4. verify AI-context filtering implications
5. document deviations and legal assumptions

