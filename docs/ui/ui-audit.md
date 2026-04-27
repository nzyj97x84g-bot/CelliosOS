# UI Audit (UI-Phase 0)

> Hinweis: Dieses Dokument beschreibt den Stand zum Zeitpunkt von UI-Phase 0 (Bestandsaufnahme).
> Der aktuelle Umsetzungsstand ist in `docs/ui/ui-finalization-v1.md` dokumentiert.

## Scope

Bestandsaufnahme der aktuellen UI-Struktur ohne Fachlogik-Änderung.  
Stand: aktuelle Codebasis nach Architekturphasen A0–A15.

## 1) Hauptansichten (Top-Level Tabs)

In `app/page.jsx` sind aktuell folgende Hauptbereiche sichtbar:

- `buy` (Einkauf, bereits in Modulkomponente ausgelagert)
- `dash` (Dashboard)
- `kpi`
- `cash` (mit Subtabs `plan`, `exp`, `inc`, `ledger`)
- `sales` (mit Subtabs `pipeline`, `contacts`, `companies`, `activities`)
- `cap` (Kapazität/People/Hours-Bereiche)
- `proj`
- `fund`
- `risk`
- `ai`
- `set`
- `survey` / `onedrive` als Coming-Soon-Flächen

## 2) Modulare vs. monolithische UI

Bereits modularisiert:

- Purchasing UI liegt unter `src/modules/purchasing/components/`
  - `PurchasingPage`
  - `PurchaseOrderTable`
  - `PurchaseRequestTable`
  - `SupplierTable`
  - `InvoiceTable`
  - `PurchasingAuditTimeline`
  - `PurchasingKpiCards`

Noch primär monolithisch in `app/page.jsx`:

- Dashboard
- KPI
- Cashflow
- CRM/Sales
- Capacity
- Projects
- Funding
- Risk
- AI
- Settings

## 3) Tabellen-/Datenansichten (IST)

Aktuell vorhanden:

- Mehrere tabellarische/zeilenbasierte Views in Dashboard, Cashflow, Sales, Capacity, Projects, Risk.
- Purchasing-Tabellen als modulare Komponenten vorhanden.

Aktueller Pattern-Mix:

- HTML-`<table>` + viele manuelle `div`-Grid-Listen.
- Keine zentrale `DataTable`-Abstraktion für Nicht-Purchasing-Module.

## 4) Formulare und Eingaben (IST)

Aktuell vorhanden:

- Viele Inline-Formulare mit `input`, `select`, projektspezifischen Controls.
- Wiederkehrende Feldbausteine (`IR`, `Sel`) in vielen Views genutzt.

Auffällig:

- Form-Layouts sind teils konsistent (`lp-edit-grid`), teils individuell mit Inline-Styles.
- Validierungs-/Fehlerdarstellung ist je Bereich heterogen.

## 5) States (Loading / Empty / Error / Success)

Bereits umgesetzt:

- Purchasing: Loading-/Error-/Info-Zustände sichtbar und einheitlicher.
- Einzelne Empty-States in mehreren Bereichen vorhanden.

Inkonsistenz:

- Globale Zustandsmuster (`EmptyState`, `LoadingState`, `ErrorState`) sind noch nicht als zentrales Design-System-Pattern vereinheitlicht.

## 6) Navigationsstruktur (IST)

- Horizontale Tab-Navigation (`lp-tabbar`) als Primärnavigation.
- Subtabs in einzelnen Domänen (Cash, Sales, Purchasing).
- Kein separates AppShell/Sidebar/Topbar-Layoutsystem als dedizierter Design-System-Layer.

## 7) Styling-/Design-System-Reifegrad

Aktueller Zustand:

- Starker Einsatz von wiederkehrenden `lp-*` Klassen.
- Hoher Anteil an Inline-Styles in Fachansichten.
- Farb-/Spacing-Logik teils zentral über `C`, teils lokal eingebettet.

Fehlende Phase-B-Artefakte (noch nicht gestartet):

- `src/design-system/tokens/*`
- `src/design-system/theme/*`
- `src/design-system/components/*` als vollständige zentrale Basisbibliothek
- `src/design-system/patterns/*` / `layouts/*`

## 8) Konkrete Inkonsistenzen (priorisiert)

1. **Layout-Architektur**
   - AppShell/Sidebar/Topbar nicht als klare Design-System-Layer getrennt.
2. **Tabellenpattern**
   - Unterschiedliche Darstellungsarten, keine zentrale DataTable in allen Modulen.
3. **Formularpattern**
   - Wiederkehrende Inputs vorhanden, aber kein einheitlicher globaler Form-Component-Stack.
4. **State-Pattern**
   - Loading/Empty/Error/Success sind vorhanden, aber nicht als zentrale Pattern-Komponenten standardisiert.
5. **Inline-Styles**
   - Hohe Inline-Style-Dichte erschwert systematische UI-Weiterentwicklung.

## 9) Risiken für UI-Phase 1+

- Parallelbetrieb von Legacy-Styles und Design-System kann Übergangsinkonsistenzen erzeugen.
- Große Restfläche in `app/page.jsx` erhöht UI-Refactoring-Aufwand.
- Ohne schrittweisen Austausch drohen visuelle Brüche zwischen Modulbereichen.

## 10) Empfehlung für nächsten Schritt (UI-Phase 1)

- `src/design-system/` Grundstruktur anlegen:
  - `tokens/` (colors, spacing, typography, radius, shadows, breakpoints, zIndex)
  - `theme/` (Theme-Datei + Provider)
  - `docs/` (Design-System-Basisregeln)
- Noch keine Fachlogik ändern.
- Bestehende Farbwelt aus aktuellem UI ableiten und in Tokens überführen.
