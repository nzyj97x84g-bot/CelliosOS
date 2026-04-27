# Module Structure Rules

Every business module follows:

```txt
src/modules/<module>/
  components/
  domain/
  server/
  db/ (optional: migration/rls; alternatively central db folders)
  tests/
```

Responsibilities:
- `components/`: UI only
- `domain/`: types/schemas/workflows/rules/mappers
- `server/`: actions/services/repositories/policies
- `tests/`: domain/service/permission tests

Forbidden:
- business rules in UI
- direct external integration calls in UI
- frontend-only permission decisions for sensitive operations
