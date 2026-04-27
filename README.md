# CelliosOS / Launchpad

CelliosOS is an internal business platform for planning, purchasing, project steering, people management, cashflow, KPI monitoring and audit-ready operations.

The current system is in an architecture-refactoring phase from a large monolithic page to a modular domain-monolith structure.

## Tech Stack

- Next.js (App Router)
- React
- TypeScript (incremental migration)
- Supabase Auth + profile/permissions data
- Microsoft Graph API (SharePoint Excel integration)
- Zod validation in service layer

## Local Setup

1. Install dependencies:

```bash
npm install
```

1. Create local environment:

```bash
cp .env.example .env.local
```

1. Start development server:

```bash
npm run dev
```

4. Build for production check:

```bash
npm run build
```

5. Lint check:

```bash
npm run lint
```

6. Domain tests (node:test):

```bash
node --test src/modules/purchasing/tests/*.test.ts
```

## Environment Variables

See `.env.example`.

Important rule:

- Variables prefixed with `NEXT_PUBLIC_` are client-visible.
- All secrets (service role keys, client secrets) must stay server-only.

## Current Architecture Status

- Existing production logic currently lives mostly in `app/page.jsx`.
- Architecture skeleton is introduced under `src/` and expanded step-by-step.
- During refactoring, existing business behavior must remain stable.
- Purchasing is now split into module components/service/repository/domain structure.

## Module Boundaries (Target)

- `src/core`: cross-cutting foundations (auth, permissions, audit, privacy, events)
- `src/modules`: domain modules (starting with purchasing)
- `src/integrations`: external systems (Supabase, Microsoft Graph, email, storage)
- `src/shared`: reusable UI, hooks, utilities, types
- `docs`: architecture/security/privacy/runbook documentation

## Key Documentation

- Architecture decision: `docs/architecture/0001-modular-domain-monolith.md`
- Module boundaries: `docs/architecture/module-boundaries.md`
- Data/event flow: `docs/architecture/data-flow.md`
- Feature flags: `docs/architecture/feature-flags.md`
- Permissions: `docs/security/permissions.md`
- Secrets handling: `docs/security/secrets.md`
- Privacy baseline: `docs/privacy/dsgvo.md`
- Data classification: `docs/privacy/data-classification.md`
- Local/deploy/backup runbooks: `docs/runbook/`
- ADR template: `docs/decisions/adr-template.md`

## Security Principles

- Server-side authorization is mandatory for sensitive read/write actions.
- UI checks are UX-only and never replace server checks.
- Secrets must never be committed to git or leaked to client code.
- Feature flags are rollout controls only and never replace permissions.

## Data Sources (Current)

- Supabase: auth, user profiles, employee directory
- SharePoint Excel via Graph API: purchasing operational data

## Refactoring Rule

Do not add major new features directly in `app/page.jsx`.
Prefer extracting logic into `src/modules`, `src/core`, `src/integrations`, and `src/shared`.

## AI-Agent Guardrails (Project)

- Keep existing behavior stable during architecture refactoring.
- No direct Excel/Graph logic in UI components.
- Use service/repository boundaries for new server-side mutations.
- Perform build checks after each phase-level change.