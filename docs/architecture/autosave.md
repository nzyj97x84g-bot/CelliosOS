# Autosave Strategy

## Purpose

Define how autosave/draft persistence works without changing business approval semantics.

## Core Principles

- Autosave protects user input from loss.
- Autosave does not finalize critical domain actions.
- Draft persistence is separate from explicit submit/approve/reject transitions.

## Allowed via Autosave

- Intermediate form edits
- Draft creation/update
- Non-final field changes where domain allows drafts

## Never Triggered by Autosave

- submit / approve / reject / release
- delete / archive
- role/permission changes
- externally visible export actions

## Technical Flow

```txt
Form state
  -> debounce
  -> useAutosave hook
  -> server endpoint/action
  -> autosave_drafts (or target entity if explicitly allowed)
```

## Status Model

- `idle`
- `unsaved`
- `saving`
- `saved`
- `error`

UI should communicate these states through a reusable indicator.

## Data and Privacy

- Do not autosave secrets.
- Do not autosave sensitive data without explicit approval.
- For personal data, align with data classification and retention policies.

## Audit Guidance

- Final domain actions: full audit events.
- Autosave drafts: lightweight technical tracking (`updated_at`, optional activity logs).
