# Agent Governance Summary

## Welche Regeldateien wurden angelegt?

- `AGENTS.md`
- `.cursor/rules/00-project-overview.md`
- `.cursor/rules/01-architecture.md`
- `.cursor/rules/02-module-structure.md`
- `.cursor/rules/03-security-permissions.md`
- `.cursor/rules/04-privacy-dsgvo.md`
- `.cursor/rules/05-data-access-integrations.md`
- `.cursor/rules/06-audit-events.md`
- `.cursor/rules/07-ui-design-system.md`
- `.cursor/rules/08-testing.md`
- `.cursor/rules/09-documentation.md`
- `.cursor/rules/10-change-safety.md`

## Welche Lastenhefte sind aktuell gültig?

- `docs/requirements/A_architektur-skelett_v1.1.md`
- `docs/requirements/B_ui-ux-design-system_v1.0.md`
- `docs/requirements/C_agenten-regeln-repo-governance_v1.0.md`

## Welche Cursor-Regeln existieren?

Die Regeln sind thematisch getrennt nach Projektüberblick, Architektur, Modulstruktur, Security, DSGVO, Datenzugriff, Audit/Events, UI, Testing, Doku und Change-Safety.

## Wie sollen neue Module angelegt werden?

Über die Struktur in `templates/module/`:
- `components/`
- `domain/`
- `server/`
- `tests/`

## Wie sollen neue UI-Komponenten angelegt werden?

- Wiederverwendbare Basiskomponenten im Design-System (`src/design-system/`).
- Modulspezifische UI in `src/modules/<module>/components`.
- Startvorlage: `templates/component/ExampleComponent.tsx`.

## Welche Definition of Done gilt?

Build + relevante Tests müssen grün sein, Layer-Regeln eingehalten werden, Security/Audit/Privacy-Regeln erfüllt sein, Doku aktualisiert und Restrisiken benannt werden (siehe `AGENTS.md` und `.cursor/rules/10-change-safety.md`).

## Welche Risiken bleiben?

- Einige Governance-Regeln sind als kompakte Kurzversion hinterlegt und können später weiter ausdetailliert werden.
- Test-Runner für Alias-Auflösung ist noch nicht vollständig vereinheitlicht (`node --test` vs. aliasbasierte Imports).

## Welche nächsten Schritte sind empfohlen?

1. Falls gewünscht, Regeln in `.cursor/rules/` textlich auf Vollfassung erweitern.
2. Test-Runner harmonisieren (z. B. Vitest), um Alias-Probleme vollständig zu beseitigen.
3. Danach UI-Folgeprojekt gemäß Lastenheft B starten (Phase 0/1).
