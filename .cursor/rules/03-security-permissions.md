# Security and Permission Rules

Frontend visibility is UX only, not security.

For sensitive reads/writes, server side must:
1. authenticate user
2. validate input
3. check permission
4. execute use case
5. write audit
6. return standardized response

Use:

```ts
assertCan(user, action, resource)
```

Never expose secrets or raw stack traces to clients.

Critical action rule:
- Autosave/drafts may persist interim input.
- Final actions (approve/reject/submit/delete/role change) must remain explicit user actions with permission check and audit.
