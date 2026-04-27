# ADR 0001: Modularer Domain-Monolith

## Status
Accepted

## Kontext
CelliosOS wächst von einem funktionsfähigen Next.js-System zu einer internen Unternehmensplattform mit stark gekoppelten Fachdomänen.

## Entscheidung
Wir verwenden einen modularen Domain-Monolithen.

## Gründe
- Starke Interdependenzen zwischen Modulen
- Einheitliche Rechte-, Audit- und Datenschutzlogik
- Schnelle iterative Entwicklung
- Einfache lokale Entwicklung
- Spätere Herauslösung einzelner Module bleibt möglich

## Konsequenzen
- Klare Modulgrenzen
- Keine direkte Querlogik zwischen Modulen
- Domain-Events für Interdependenzen
- Server-side Policies sind verpflichtend
