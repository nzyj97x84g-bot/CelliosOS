# Module Boundaries

This document defines intended boundaries while refactoring from the monolithic `app/page.jsx`.

## Rule Summary

- UI components may trigger server actions but must not contain storage-specific logic.
- Domain code must not import React, Next.js or integration clients.
- Service code orchestrates permissions, validation, repositories, audit and events.
- Integrations are isolated under `src/integrations`.

## Transition Note

During the migration period, compatibility wrappers are allowed to keep existing behavior stable.
