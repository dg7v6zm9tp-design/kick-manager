# Kick Manager

Fußballmanager im Browser mit fiktiven Vereinen: Verein wählen, Aufstellung und
Taktik festlegen, am Transfermarkt handeln und jedes Spiel im Live-Ticker mit
2D-Draufsicht verfolgen. Läuft komplett im Browser, Spielstände liegen im
localStorage (3 Speicherplätze, Export/Import als JSON). Als PWA installierbar.

## Befehle

```bash
npm install
npm run dev      # Entwicklungsserver
npm run test     # Unit-Tests (Vitest)
npm run build    # Typprüfung + Build nach dist/
npm run preview  # Build lokal ansehen (inkl. Service Worker)
```

## Aufbau

- `src/engine/` – Spiellogik ohne React: Zufall (seedbar), Liga-Generator,
  Match-Engine, Saisonablauf, Transfers, Finanzen, Saisonwechsel, Speicherformat
- `src/store/` – Zustand-Store und Zugriff auf den localStorage
- `src/screens/`, `src/components/` – Oberfläche (React + Tailwind)
- `pwa/sw-template.js` – Vorlage für den Service Worker; `vite.config.ts`
  erzeugt daraus beim Build `sw.js` mit allen App-Dateien

Die Projektregeln stehen in `CLAUDE.md`.
