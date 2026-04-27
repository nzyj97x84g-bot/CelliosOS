# Cellios Design System

## Purpose

This document defines the current design-system baseline, migration status and usage rules.

## Scope (Current)

- token definitions in `src/design-system/tokens/`
- theme composition in `src/design-system/theme/celliosTheme.ts`
- theme context provider in `src/design-system/theme/ThemeProvider.tsx`
- base components in `src/design-system/components/`
- layout primitives in `src/design-system/layouts/`
- enterprise patterns in `src/design-system/patterns/`

## Principles

- Preserve existing Cellios color world.
- Centralize visual decisions (color, spacing, typography, radius, shadow, z-index, breakpoints).
- Keep module UI free from ad-hoc base style decisions over time.

## Current Token Files

- `colors.ts`
- `spacing.ts`
- `typography.ts`
- `radius.ts`
- `shadows.ts`
- `zIndex.ts`
- `breakpoints.ts`

## Implemented Layers

- **Tokens**: `colors`, `spacing`, `typography`, `radius`, `shadows`, `zIndex`, `breakpoints`
- **Components**: `Button`, `Card`, `Badge`, `Input`, `Select`, `Textarea`, `Tabs`, `Table`, `Modal`, `Drawer`, `Alert`, `Tooltip`, `Toast`, `Breadcrumb`
- **Layouts**: `AppShell`, `Sidebar`, `Topbar`, `PageShell`, `ModulePage`, `DashboardGrid`, `SplitPane`, `DetailPageLayout`, `SettingsLayout`
- **Patterns**: `DataTable`, `FilterBar`, `EmptyState`, `LoadingState`, `ErrorState`, `SuccessState`, `WarningState`, `ConfirmDialog`, `StatusBadge`, `MetricCard`, `StatCard`, `PageHeader`, `SectionHeader`, `ActivityTimeline` and additional advanced patterns

## Migration Note

The system has been adopted incrementally across core modules (Dashboard, KPI, Cashflow, Sales, Capacity, Projects, Funding, Risks, AI, Purchasing, Settings).
Remaining legacy inline style areas are transitional and should be replaced by design-system patterns in small slices.

## Non-Goals

- No business logic changes in design-system migration work.
- No changes to auth, permissions, audit pipelines or backend contracts.

## Done Criteria for New UI Work

- Uses design-system tokens/components first.
- Uses `ModulePage`/`PageShell` for top-level consistency.
- Includes explicit empty/loading/error state where data can be absent or delayed.
- Uses textual status indicators (`StatusBadge`) and not color-only semantics.
