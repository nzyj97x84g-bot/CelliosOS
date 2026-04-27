# Lastenheft C — Agenten-Regeln & Repo Governance

Version: 1.0  
Status: dauerhaft verbindlich

## Ziel

Dauerhafte Verankerung von Architektur-, Security-, DSGVO-, UI-, Test- und Doku-Regeln im Repository.

## Verbindliche Artefakte

- `AGENTS.md` im Root
- `.cursor/rules/` mit thematisch getrennten Regeldateien
- `docs/requirements/` mit versionierten Lastenheften
- `templates/` für Module/Komponenten/Services/Repositories/ADRs
- Definition of Done als verbindliche Checkliste

## Kernprinzipien

1. Keine unkontrollierten Großumbauten ohne Phasenbezug.
2. Keine direkte UI-Datenquellenmutation.
3. Mutationen: server-side permission + validation + audit.
4. Privacy/DSGVO-Regeln dauerhaft referenzieren.
5. Design-System-Regeln dauerhaft referenzieren.
6. Dokumentation als Pflichtbestandteil.

## Phase-15-Abschluss

Nach Umsetzung wird erstellt:

- `docs/architecture/agent-governance-summary.md`

Dieses Dokument beschreibt Regeldateien, gültige Lastenhefte, Definition of Done, Templates, Rest-Risiken und empfohlene nächste Schritte.
