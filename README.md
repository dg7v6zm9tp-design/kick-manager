# Kick Manager

Fußballmanager im Browser mit dem deutschen Ligensystem aller 16 Bundesländer
(21 Landesverbände) von der untersten Kreisklasse bis zur Bundesliga: Bundesland
und Region wählen, Verein übernehmen, Aufstellung und Taktik festlegen, am
Transfermarkt handeln, Talente für Spielpraxis verleihen und Spieler (auch mit Kaufoption) ausleihen, Nationalspieler zu Länderspielpausen, WM und EM abstellen, eigene Formationen auf dem Feld zusammenschieben und speichern,
Spielanweisung und Rollen (Kapitän, Elfmeter, Freistöße) festlegen,
den Trainingsschwerpunkt setzen, müde Stammspieler schonen, die Stimmung im
Kader im Blick behalten, Fragen auf der Pressekonferenz beantworten,
Verträge über bis zu fünf Saisons aushandeln (auf Wunsch mit Ausstiegsklausel; nach dem letzten Spieltag schon gegen das Budget der neuen Saison), Klauseln fremder Spieler ziehen, ab der Winterpause Vorabverträge mit Spielern schließen, deren Vertrag ausläuft (und eigene Spieler gegen Abwerbeversuche halten), einen Kader mit bis zu 30 Spielern führen, einen Trainerstab (Co-Trainer, Torwarttrainer,
Physio, Chefscout, Jugendtrainer) einstellen – auch mit Vereinslegenden, die nach dem Karriereende zurückkehren –, eine zweite Mannschaft (U23) als Brücke zwischen U19 und Profis gründen, Scouts in 23 Länder schicken und dort Talente und Schnäppchen entdecken, 13 Szenarien auf drei Schwierigkeitsgraden mit Sternen und Gesamtfortschritt über alle Spielstände spielen, die Vereinschronik als Zeitstrahl ansehen und als Bild teilen, im Transferticker Gerüchte und Wechsel verfolgen,
jedes Spiel im Live-Ticker mit 2D-Draufsicht verfolgen und danach die Noten (1–6) lesen,
im Pokal (DFB-Pokal, Landespokal, Kreis- bzw. Bezirkspokal) bis ins Elfmeterschießen zittern,
mit einem Bundesligisten im Europapokal (Meister-, Europa- und Konferenzpokal mit
Ligaphase, Hin- und Rückspiel) gegen echte europäische Vereine antreten,
Talente beim Sichtungstag für die eigene U15, U17 und U19 gewinnen, ihnen Spielzeit geben und hochziehen, auf dem gezeichneten Vereinsgelände Stadion,
Trainingsgelände, Jugendakademie (bis zu 75 Plätze, sechs Abteilungen wie Internat und Sportmedizin, eigener Ruf, Förderverträge,
Ausbildungsentschädigung, Junioren-Pokal und Endrunden) und Fanshop ausbauen,
fremde Spieler scouten und mit eigenen vergleichen, den Kaderetat des Vorstands zwischen Gehältern und Ablösen aufteilen, das Stadion
mit jedem Aufstieg weiter ausbauen (bis zum Neubau mit 80.000 Plätzen in der Bundesliga), Eintrittspreise festlegen, ab der 3. Liga die Lizenzauflagen erfüllen (sonst drohen Punktabzug und Zwangsabstieg), einen Hauptsponsor wählen, Stadionname, Banden, Ärmel, Ausrüster, Trainingsanzug und VIP-Logen vermarkten, die Fans bei Laune halten
(Stimmung, Publikumsliebling, Fantag, Proteste), in Derbys gegen feste Rivalen (Revierderby, Stadt- und Lokalderbys) mit
mehr Zuschauern und eigener Derbybilanz bestehen
und sich über Aufstiege und Jobangebote nach oben arbeiten – je größer der Ruf als Trainer,
desto höher die Vereine, die anrufen (Trainerprofil mit Lebenslauf und Trainerrangliste; die anderen Trainer machen eigene
Karrieren mit Entlassungen, Wechseln und Ruhestand im Trainerkarussell). Den eigenen Trainervertrag (Gehalt, Laufzeit, Prämien
für Aufstieg, Titel und Saisonziel, Abfindung) verhandelt man mit dem Vorstand nach; Gehalt und Prämien landen auf dem
Privatkonto, von dem man Immobilien, Aktien erfundener Firmen und Luxusgüter kauft. Eine Saisonvorschau der Experten
(Favoriten, Abstiegskandidaten, Geheimtipp) wird am Saisonende mit der Tabelle abgeglichen; nach jedem Spieltag zeigt eine Simulation der restlichen Saison, wie wahrscheinlich jeder Verein auf welchem Platz landet (Meister, Aufstieg, Relegation, Abstieg). Statistiken über
alle Saisons (Bilanz, Rekorde, ewige Tabellen, Elf der Saison, Spieler des
Spieltags, Karrieredaten, Entwicklungskurve je Spieler und je Spieltag, Spielerentwicklung zum Saisonende
und über den Sommer, Saisonverlauf von Tabellenplatz,
Kontostand, Zuschauern und Fanstimmung), ein Vereinsmuseum (Titel,
Aufstiege, Chronik, Vereinslegenden) und 162 Erfolge mit Fortschrittsanzeige halten die Karriere fest. Vereinsnamen und
-farben sind echt, Wappen selbst gezeichnet, alle Spieler erfunden – mit Namen aus
37 Ländern (in der Bundesliga etwa die Hälfte Ausländer, in der Kreisliga wenige), jeder
mit eigenem gezeichnetem Gesicht, das mit dem Alter Bart, graue Haare und Falten bekommt, und mit
Eigenschaften wie Kopfballstark, Spielmacher, Heißsporn oder Verletzungsanfällig, die im
Spiel und im Ticker wirken.
Läuft komplett im Browser, Spielstände liegen im localStorage
(3 Speicherplätze, Export/Import als JSON). Als PWA installierbar.

## App

Die App läuft unter **https://dg7v6zm9tp-design.github.io/kick-manager/** und lässt sich wie eine
normale App installieren; danach startet sie vom Home-Bildschirm und läuft auch offline.

- **iPhone/iPad:** Adresse in Safari öffnen → Teilen-Symbol → „Zum Home-Bildschirm“.
- **Android:** Adresse in Chrome öffnen → Menü (⋮) → „App installieren“ bzw. „Zum Startbildschirm hinzufügen“.
- **Computer:** In Chrome oder Edge das Installieren-Symbol in der Adressleiste antippen.

Spielstände liegen auf dem Gerät (localStorage). Zum Umziehen auf ein anderes Gerät im Menü unter
„Exportieren“ sichern und auf dem neuen Gerät unter „Importieren“ laden.

Jeder Push auf `main` startet den Workflow `.github/workflows/pages.yml`: Tests, Build und
Bereitstellung auf GitHub Pages. Ist das Gerät online, lädt die installierte App beim Start die
neueste Version.

## Befehle

```bash
npm install
npm run dev      # Entwicklungsserver
npm run test     # Unit-Tests (Vitest)
npm run build    # Typprüfung + Build nach dist/
npm run preview  # Build lokal ansehen (inkl. Service Worker)
```

## Aufbau

- `src/data/germany.ts` – Vereine der Bundesliga bis Oberliga (Stand 2025/26, ohne Gewähr)
- `src/data/verbaende.ts` – Landesverbände, Oberligen, Regionalligen, Ligen- und Pokalnamen
- `src/data/regions.ts` – Regionen der Amateurligen mit echten Ortsnamen
- `src/data/europe.ts` – europäische Vereine (Teilnehmer 2025/26)
- `src/data/names.ts` – Vor- und Nachnamen aus 37 Ländern
- `src/engine/` – Spiellogik ohne React: Zufall (seedbar), Ligenwelt,
  Match-Engine, Schnellsimulation, Saisonablauf, Pokal, Europapokal, Auf-/Abstieg, Jobangebote und Trainerruf,
  Formationen (auch eigene), Spielanweisungen und Rollen, Jugend mit U15/U17/U19 und drei Jugendligen, Sichtungstag, Jugendakademie mit Abteilungen und Ruf, Ehrentafel, Scouting, Training, Kondition, Noten,
  Moral, Pressekonferenzen, Vertragsverhandlungen, Trainerstab, Transferticker, Leihgeschäfte, Nationalspieler, Ausstiegsklauseln, Vorabverträge, Lizenzierung,
  Stadion und Sponsor, Anlagen (Trainingsgelände, Fanshop), Fans, Spielergesichter und -eigenschaften,
  Statistik und Saisonverlauf, Vereinsmuseum und Erfolge, Transfers, Finanzen mit Kaderetat, Finanzplan und Gehaltsplanung, Siegchance per Simulation, Ligaprognose mit Platzierungswahrscheinlichkeiten,
  Saisonwechsel, Speicherformat
- `src/store/` – Zustand-Store und Zugriff auf den localStorage
- `src/screens/`, `src/components/` – Oberfläche (React + Tailwind)
- `pwa/sw-template.js` – Vorlage für den Service Worker; `vite.config.ts`
  erzeugt daraus beim Build `sw.js` mit allen App-Dateien

Die Projektregeln stehen in `CLAUDE.md`.
