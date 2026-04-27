# Secrets and ENV Handling

## Purpose

This document defines how secrets and environment variables must be handled in CelliosOS.

## Core Rules

- Never commit secrets to git.
- Never put secrets in client-side code.
- Only variables prefixed with `NEXT_PUBLIC_` may be exposed to the browser.
- All privileged keys must remain server-only.
- Do not log secrets in errors or debug output.

## Current Environment Variables

Client-visible:

- `NEXT_PUBLIC_SUPABASE_URL`
- `NEXT_PUBLIC_SUPABASE_ANON_KEY`

Server-only:

- `SUPABASE_SERVICE_ROLE_KEY`
- `AZURE_TENANT_ID`
- `AZURE_CLIENT_ID`
- `AZURE_CLIENT_SECRET`
- `GRAPH_EXCEL_DRIVE_ID`
- `GRAPH_EXCEL_ITEM_ID`
- `GRAPH_EXCEL_WORKSHEET`

## Operational Recommendations

- Keep `.env.local` only on trusted machines.
- Rotate service keys on leak suspicion.
- Restrict production secret access to minimum required operators.
- Validate required envs at startup in server integrations/services.

## Anti-Patterns

- Storing service-role keys in UI components.
- Copying secrets into markdown docs or code comments.
- Returning raw integration errors containing token values.

