# Lastenheft A — CelliosOS Architektur-Skelett

Version: 1.2  
Status: verbindlich

## Zweck

Technisches Fundament für eine langfristig erweiterbare, sichere und wartbare CelliosOS-Plattform als modularer Domain-Monolith mit verbindlicher Supabase-Persistenzstrategie für neue persistente Eingaben.

## Kernregeln

- Keine Big-Bang-Neuentwicklung.
- Keine großen neuen Fachfeatures während des Refactorings.
- Jede neue/refaktorierte Datei mit Header-Kommentar.
- Server-side Security ist verpflichtend.
- DSGVO by design.
- Architektur vor Geschwindigkeit.

## Zielarchitektur

- Modularer Domain-Monolith mit klaren Layern (`core`, `modules`, `integrations`, `design-system`, `shared`).
- API-first für fachliche Aktionen.
- Service/Repository-Kapselung.
- Audit, Events, Feature Flags und Privacy als Querschnitt.
- Supabase/Postgres als strategisches Standard-Persistenzziel für neue persistente Daten.

## Verbindliche Phasen

0. Vorbereitung  
1. Zielstruktur  
2. Shared Utilities  
3. Integrationslayer  
4. Core Permissions  
5. Core Audit  
6. Purchasing Domain  
7. Purchasing Repository  
8. Purchasing Service  
9. Purchasing UI  
10. Fachliche API-Routen  
11. Privacy Layer  
12. Domain Events  
13. Feature Flags  
14. Dokumentation finalisieren  
15. Agenten-Regeln und Repo Governance verankern  
16. Supabase Persistence & Autosave Foundation

## Phase 16 — Supabase Persistence & Autosave Foundation

### Architekturentscheidung

- Nicht: „eine Datenbank pro Funktion“.
- Verbindlich: eine zentrale Supabase/Postgres-Datenbank als Single Source of Truth mit sauber getrennten Tabellen je Modul/Domäne.
- Externe Quellen (Excel/Graph/OneDrive) bleiben Integrationen und werden schrittweise über Repositories auf Supabase migrierbar gekapselt.

### Persistenzgrundsatz

Für jede neue persistente Eingabe muss vor UI-Umsetzung geklärt sein:

- Zieltabelle und Datenmodell
- Lese-/Schreibrechte (RLS + Service-Policy)
- Auditverhalten
- Validierung
- Draft/Autosave-Strategie
- DSGVO-/Retention-Relevanz

### Verbindlicher Schreibfluss

```txt
UI
  -> Server Action / Route
  -> Zod Server Validation
  -> Permission Check (assertCan)
  -> Service
  -> Repository
  -> Supabase/Postgres
  -> Audit / optional Domain Event
```

### Verbindliche Lieferartefakte in Phase 16

- `docs/architecture/persistence-strategy.md`
- `docs/architecture/autosave.md`
- `src/core/persistence/*`
- `src/shared/hooks/useAutosave.ts`
- `src/design-system/patterns/AutosaveIndicator.tsx`
- `db/migrations/*autosave_drafts*.sql`
- `db/policies/autosave_drafts.rls.sql`

### Akzeptanzkriterien Phase 16

1. Supabase/Postgres als Standard-Persistenzziel dokumentiert.
2. Repository-Konvention dokumentiert.
3. `autosave_drafts` Migration vorhanden.
4. RLS für `autosave_drafts` vorhanden.
5. `useAutosave` Hook vorhanden.
6. `AutosaveIndicator` vorhanden.
7. Kritische Aktionen bleiben explizit (nicht per Autosave).
8. Build bleibt grün.

## Referenzen

- Architekturübersicht: `docs/architecture/`
- Persistence-Strategie: `docs/architecture/persistence-strategy.md`
- Autosave-Strategie: `docs/architecture/autosave.md`
- Abschlusszusammenfassung A: `docs/architecture/refactor-summary.md`
