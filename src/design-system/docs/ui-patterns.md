# UI Patterns

## Purpose

Defines baseline UI pattern intentions for later implementation phases.

## Target Pattern Families

- Data table and filter bars
- Form layout and validation feedback
- Detail headers and timelines
- Empty/loading/error/success states
- Navigation shell (sidebar/topbar/page shell)

## Phase Status

UI phases 1-6 are implemented in the current codebase.
The pattern layer is actively used in production views.

## Phase 3 Update

Layout foundations are now available under `src/design-system/layouts/`:

- `AppShell`
- `Sidebar`
- `Topbar`
- `PageShell`
- `ModulePage`
- `DashboardGrid`
- `SplitPane`
- `DetailPageLayout`
- `SettingsLayout`

These components are structural primitives only and do not contain business logic.

## Phase 4 Update

Enterprise UI patterns are now available under `src/design-system/patterns/`:

- `DataTable`
- `FilterBar`
- `SavedViews`
- `DetailHeader`
- `DetailDrawer`
- `ActivityFeed`
- `AuditTimeline`
- `Timeline`
- `Stepper`
- `EmptyState`
- `LoadingState`
- `ErrorState`
- `SuccessState`
- `WarningState`
- `ConfirmDialog`
- `PermissionGate`
- `CommandPalette`
- `GlobalSearch`

## UI Harmonization Update

Additional reusable UI primitives were introduced for app-wide harmonization:

- Components:
  - `Tooltip`
- Patterns:
  - `PageHeader`
  - `SectionHeader`
  - `StatusBadge`
  - `StatCard`
  - `MetricCard`
  - `ActivityTimeline`

These patterns support consistent page headers, status semantics and data-oriented blocks across modules without changing business logic.

## Adoption Snapshot

- **Reference module**: Purchasing (forms, workflow lists, audit, KPI overview)
- **Professionalized core views**: Dashboard, KPI, Cashflow, Sales/CRM, Projects, Risks, Funding, AI
- **Admin/Settings/People**: harmonized with settings-driven structure and summary cards
- **Global polish**: focus-visible states, responsive grid fallbacks, standardized empty/loading states

## Remaining Transitional Areas

- `app/page.jsx` still contains legacy monolithic UI regions with incremental harmonization.
- Some historical `lp-*` utility classes and inline styles remain until full modular extraction is complete.

## Recommended Next Iteration

- Continue extracting large view blocks from `app/page.jsx` into `src/modules/*/components`.
- Replace remaining ad-hoc list renderings with `DataTable` + `StatusBadge`.
- Expand `ErrorState` adoption for all async data surfaces that can fail.
