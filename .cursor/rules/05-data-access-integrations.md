# Data Access and Integration Rules

UI must not access data sources directly.

Forbidden in UI:
- direct Supabase mutations
- direct Graph/Excel calls
- direct external API mutations

Required flow:

```txt
UI -> action/route -> service -> repository -> integration/database
```

Integrations live in `src/integrations/`.

Persistence baseline:
- Supabase/Postgres is the default persistence target for new persistent data.
- Each new persistent entity needs migration + RLS + repository + validation strategy.
- Use one central database with separated module/domain tables.

Autosave baseline:
- Prefer autosave drafts for long-running form input where data loss risk exists.
- Autosave must not trigger critical final actions (approve/reject/submit/delete/role changes).
