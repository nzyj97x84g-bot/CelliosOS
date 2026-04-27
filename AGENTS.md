

# This is NOT the Next.js you know

This version has breaking changes — APIs, conventions, and file structure may all differ from your training data. Read the relevant guide in `node_modules/next/dist/docs/` before writing any code. Heed deprecation notices.



# CelliosOS Agent Rules

## 1. Project Mission

CelliosOS is a modular internal enterprise platform. The architecture is a modular domain monolith and must grow incrementally without chaotic one-off implementations.

## 2. Golden Rules

1. Do not add large new features to `app/page.jsx`.
2. Do not put business logic into React components.
3. Do not call Supabase/Graph/Excel directly from UI components.
4. Every write operation must run through a service.
5. Every write operation must perform server-side permission checks.
6. Every write operation must create an audit event.
7. Every input must be validated server-side.
8. Secrets must never be exposed to client code.
9. Personal and sensitive data must follow privacy rules.
10. Global UI components must live in `src/design-system/`.
11. New modules must follow module templates.
12. Every new file must include a header comment.
13. Build must be green after each phase.
14. New persistent inputs require a documented persistence strategy.
15. Supabase/Postgres is the default target for new persistent data.
16. UI must never write directly to Supabase; use action -> service -> repository.
17. Use autosave/drafts for long-running form input where appropriate.
18. Critical actions remain explicit (approve/reject/submit/delete/permission changes).

## 3. Architecture

Main areas:

```txt
src/core/
src/modules/
src/integrations/
src/design-system/
src/shared/
```

## 4. Security and Privacy

- Frontend visibility rules are UX only.
- Sensitive reads/writes require server-side checks.
- Use `assertCan(user, action, resource)` for protected operations.
- Do not leak secrets or raw stack traces to clients.
- Respect DSGVO constraints for personal/sensitive data.

## 5. Definition of Done

- Build passes
- Relevant tests pass
- Layering rules respected
- No client-side secret exposure
- Mutations include permission + audit
- Documentation updated
- Risks/TODOs summarized

