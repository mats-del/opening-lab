# Opening Lab

Eine responsive Schach-Eröffnungs-App für das Lernen, Wiederholen und Verwalten eigener Repertoires.

## Funktionen

- Interaktives Schachbrett mit legalen Zügen, Brett drehen und Zugnavigation.
- Eröffnungsbibliothek mit Suche und ECO-Filtern (A–E).
- Schrittweises Durchspielen von Eröffnungslinien.
- Quiz: Finde den nächsten Zug aus einer Eröffnungsvariante.
- Persönliches Repertoire mit lokaler Speicherung im Browser.
- PGN-Import und -Export.
- Mobile- und Desktop-Layout.

## Lokal starten

Die App verwendet JavaScript-Module und lädt die Eröffnungsdaten online. Öffne den Ordner deshalb über einen lokalen Webserver, nicht direkt als `file://`-Datei.

Mit Python im Projektordner:

```bash
python -m http.server 8000
```

Danach im Browser `http://localhost:8000` öffnen.

## GitHub Pages

1. Im Repository **Settings → Pages** öffnen.
2. Unter **Build and deployment → Source** die Option **GitHub Actions** auswählen.
3. Der Workflow `.github/workflows/pages.yml` veröffentlicht die Seite automatisch bei jedem Push auf `main`.

Die Website liegt anschließend unter:

https://mats-del.github.io/opening-lab/

## Daten und Bibliotheken

- Eröffnungsnamen und Beispiel-Zugfolgen: [Lichess Chess Openings](https://github.com/lichess-org/chess-openings). Das Projekt veröffentlicht die kuratierte Datensammlung unter CC0 1.0. Die App lädt die fünf ECO-Dateien `a.tsv` bis `e.tsv` zur Laufzeit.
- Schachregeln und Zugvalidierung: [chess.js 1.4.0](https://github.com/jhlywa/chess.js), geladen über jsDelivr.
- Die Oberfläche und der persönliche Fortschritt laufen im Browser. Repertoire und Quiz-Statistik werden lokal in `localStorage` gespeichert.

## Hinweise

- Eine Internetverbindung wird für chess.js und das Laden der Lichess-Daten benötigt.
- Der persönliche Fortschritt bleibt im jeweiligen Browser gespeichert und wird nicht auf einen Server übertragen.
- Die Eröffnungsdaten sind Referenzlinien. Sie ersetzen keine Analyse mit einer Schach-Engine und enthalten nicht jede mögliche Zugumstellung.

