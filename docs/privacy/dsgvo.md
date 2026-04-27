# DSGVO / Privacy (Skeleton)

## Privacy by Design

This project applies privacy controls as architecture requirements, not optional add-ons.

## Initial Rules

- Personal and sensitive data require classification and access controls.
- Server-side permission checks are required for sensitive operations.
- Auditability is required for sensitive mutations.
- Secrets must remain server-side.

## Transition

The concrete retention, anonymization and data-subject workflows are prepared in the core privacy layer and expanded in later phases.

## Implemented Privacy Skeleton (Phase 11)

The following core files now define the technical privacy baseline:

- `src/core/privacy/privacy.types.ts`
- `src/core/privacy/dataClassification.ts`
- `src/core/privacy/retentionPolicy.ts`
- `src/core/privacy/anonymization.ts`
- `src/core/privacy/gdprExport.ts`

## Practical Development Rules

- New entities must define field-level classification before release.
- Personal or sensitive fields require explicit server-side access controls.
- Retention behavior must be defined (`delete`, `anonymize`, or `archive`).
- GDPR export handling must use centralized contracts from core privacy types.
- AI-related data processing must default to deny for sensitive classes.
