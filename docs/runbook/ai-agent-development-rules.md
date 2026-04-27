# AI Agent Development Rules

## Purpose

Defines guardrails for AI-assisted changes in this repository.

## Mandatory Rules

- Preserve existing business behavior during refactoring.
- Avoid big-bang rewrites; apply small, testable changes.
- Keep sensitive actions server-side with permission checks.
- Keep audit writes for mutations and security-relevant changes.
- Do not place secrets in code, comments, docs, or test fixtures.
- Do not bypass module boundaries with ad-hoc cross-imports.

## Architecture Rules

- Prefer changes under `src/modules`, `src/core`, `src/integrations`, `src/shared`.
- Keep UI components free of direct Excel/Graph mutation logic.
- Keep business rules in domain/service layers, not in rendering components.
- Use feature flags for rollout, never for authorization replacement.

## Validation Rules

- Run `npm run build` after substantial refactoring.
- Run lint checks on changed files.
- Keep documentation aligned with implemented architecture.

