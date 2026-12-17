# Kick Manager – Projektregeln

## Ziel
Browser-Fußballmanager. Der Spieler führt einen fiktiven Verein
durch eine Saison: Aufstellung, Taktik, Transfers, Live-Ticker.

## Tech-Stack
- React 18 + TypeScript (strict) + Vite
- Zustand für den Spielzustand
- Tailwind CSS für das Styling
- Vitest für Unit-Tests
- Keine Server-Komponente, alles läuft im Browser
- Speicherstand in localStorage

## Ordnerstruktur
- src/engine/   Spiellogik ohne React (Match-Engine, Liga, Transfers)
- src/data/     Namenslisten, Startwerte, Konstanten
- src/store/    Zustand-Store
- src/screens/  Bildschirme (Dashboard, Kader, Taktik, Spiel, Tabelle, Markt)
- src/components/ wiederverwendbare UI-Bausteine
- src/types.ts  zentrale Typen

## Regeln
- Spiellogik strikt von der UI trennen: src/engine importiert nie React.
- Zufall nur über einen seedbaren Zufallsgenerator (src/engine/rng.ts),
  damit Spiele reproduzierbar und testbar sind.
- Jede Engine-Funktion bekommt Unit-Tests.
- Nur fiktive Vereine, Spieler und Wappen – keine echten Namen oder Logos.
- Oberfläche auf Deutsch, mobil zuerst (ab 375 px Breite).
- Nach jeder Etappe: npm run test und npm run build müssen fehlerfrei laufen.
- Kleine Commits mit aussagekräftiger Nachricht auf Deutsch.

## Spielregeln
- Liga: 10 Teams, Hin- und Rückrunde = 18 Spieltage
- Sieg 3 Punkte, Unentschieden 1, Niederlage 0
- Tabelle: Punkte > Tordifferenz > geschossene Tore
- Kader: 18–25 Spieler, Positionen TW, IV, AV, ZM, OM, FL, ST
- Spielerwerte: Stärke 1–100, Alter 17–36, Form 1–10,
  Marktwert in Euro, Vertragslaufzeit in Saisons
- Formationen: 4-4-2, 4-3-3, 3-5-2, 4-2-3-1, 5-3-2
- Spielstil: defensiv / ausgewogen / offensiv; Pressing: niedrig / mittel / hoch
