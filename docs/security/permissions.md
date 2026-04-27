# Permissions Model (Skeleton)

## Principles

- UI checks are UX-only.
- Server-side checks are mandatory for sensitive reads/writes.
- Future routes and server actions should rely on central permission helpers in `src/core/permissions`.

## Transition

Current role behavior is still driven by existing app logic and is migrated incrementally into the centralized permission engine.
