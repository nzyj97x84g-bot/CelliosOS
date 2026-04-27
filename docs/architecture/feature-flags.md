# Feature Flags (Phase 13)

## Purpose

Feature flags provide controlled rollout and safe incremental delivery for new module capabilities.

## Core Rules

- Feature flags are rollout controls, not permission controls.
- Every sensitive action still requires server-side permission checks.
- User-specific overrides can be applied, but default behavior is centrally defined.

## Implemented Core Files

- `src/core/feature-flags/featureFlag.types.ts`
- `src/core/feature-flags/featureFlag.repository.ts`
- `src/core/feature-flags/featureFlags.ts`

## Default Flags

- `purchasing.v2`
- `purchasing.invoiceMatching`
- `scenarioPlanning`
- `ai.copilot`
- `documents.onedrive`
- `admin.advancedPermissions`

## Usage Example

Use in services/UI composition:

`isFeatureEnabled(user, "purchasing.invoiceMatching")`

