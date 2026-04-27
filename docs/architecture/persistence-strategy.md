# Persistence Strategy

## Purpose

Define the binding persistence strategy for new persistent business data in CelliosOS.

## Core Decision

- Use one central Supabase/Postgres database as the strategic persistence target.
- Organize data in module/domain tables (not separate databases per feature).
- Keep external systems (Excel/Graph/OneDrive) as integrations and migration bridges.

## Binding Rules

1. No new persistent UI input without a persistence strategy.
2. UI components must not call Supabase mutations directly.
3. Mutations must use: Server Action/Route -> Service -> Repository.
4. New persistent entities require:
   - migration
   - RLS enablement and policies
   - server-side validation
   - permission checks
   - audit behavior definition

## Module Persistence Conventions

Recommended module structure (or central db folders):

```txt
src/modules/<module>/
  domain/
  server/
  db/
    <module>.migration.sql
    <module>.rls.sql
```

or:

```txt
db/migrations/
db/policies/
```

## Repository Pattern

- Define repository interfaces in module/server or shared persistence types.
- Provide Supabase implementations in dedicated repository classes.
- Map Supabase errors before surfacing to UI.

## Security and Governance

- RLS is mandatory for all new persistent tables.
- RLS complements, but never replaces, service-level permission checks.
- Sensitive writes require audit coverage by design.
