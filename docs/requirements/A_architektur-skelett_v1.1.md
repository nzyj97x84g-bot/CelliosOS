# Lastenheft A — CelliosOS Architektur-Skelett

Version: 1.1  
Status: verbindlich

## Zweck

Technisches Fundament für eine langfristig erweiterbare, sichere und wartbare CelliosOS-Plattform als modularer Domain-Monolith.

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

## Aktueller Umsetzungsstatus im Repo

Phasen 0–14 sind weitgehend umgesetzt.  
Diese Version 1.1 ergänzt insbesondere die verbindliche Phase 15 (Governance-Verankerung).

## Referenzen

- Architekturübersicht: `docs/architecture/`
- Security: `docs/security/`
- Privacy: `docs/privacy/`
- Runbooks: `docs/runbook/`
- Abschlusszusammenfassung: `docs/architecture/refactor-summary.md`
