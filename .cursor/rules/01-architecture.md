# Architecture Rules

Use a modular domain-monolith architecture.

Primary areas:

```txt
src/core/
src/modules/
src/integrations/
src/design-system/
src/shared/
```

Rules:
- no large new features in `app/page.jsx`
- separate UI, domain, service, repository and integration concerns
- keep service/repository boundaries strict
- document architecture changes in `docs/architecture` or `docs/decisions`
