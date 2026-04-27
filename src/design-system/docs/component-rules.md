# Component Rules (Baseline)

## Base Rules

- Global base components belong to `src/design-system/components/`.
- Module-specific components may exist in `src/modules/<module>/components/`, but should compose design-system primitives.
- New base components must use design tokens from `src/design-system/tokens/`.
- Keep components UI-only; business rules stay in module/service layers.
- Prefer composition over deep component variants with domain-specific behavior.

## Required States (as applicable)

- default
- hover
- active
- focus
- disabled
- loading
- error
- success
- selected
- readonly
- empty

## Layout and Page Rules

- Top-level views should use `ModulePage` or `PageShell`.
- Major content blocks should use `Card`/`DataTable`/`FilterBar` patterns before custom wrappers.
- Use `SectionHeader` for panel-level structure where titles and actions exist.

## Accessibility Baseline

- keyboard reachable
- visible focus indicators
- label/field associations for forms
- status not color-only

## Table and Status Rules

- Prioritize key columns: identifier/name, status, owner, value/date, actions.
- Use `StatusBadge` for semantic status rendering wherever possible.
- Empty tables should use `EmptyState`, not plain text.

## Migration Safety Rules

- Do not change data models, permissions or workflow transitions in component refactors.
- Keep API contracts and data sources unchanged.
- Validate with `npm run build` after substantive UI edits.
