# ERD-Design-In-Browser

ERD-Editor im Browser zum Üben für DBI: Tabellen zeichnen, Beziehungen in Krähenfuß-Notation verbinden und als PNG, PDF, SVG, SQL oder JSON exportieren.

**Live:** https://adyanmidzic08.github.io/ERD-Design-In-Browser/

## Starten

`index.html` im Browser öffnen, ohne Installation und ohne Server. Alle Diagramme werden lokal im Browser gespeichert (localStorage).

## Bedienung

- Formen links auf die Fläche ziehen oder Doppelklick auf eine leere Stelle
- Doppelklick auf eine Zelle zum Bearbeiten, `Tab` springt zur nächsten Zelle bzw. legt eine neue Zeile an
- Von einem blauen Punkt am Tabellenrand zu einer anderen Tabelle ziehen erstellt eine Beziehung
- Rechtsklick auf Zeile, Tabelle, Beziehung oder Fläche öffnet das Kontextmenü
- Scrollen oder Leertaste+Ziehen verschiebt die Ansicht, `⌘/Strg`+Scroll zoomt

## Test

```bash
node tests/selfcheck.js
```
