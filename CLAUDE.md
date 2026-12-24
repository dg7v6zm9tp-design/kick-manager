# Kick Manager – Projektregeln

## Ziel
Browser-Fußballmanager. Der Spieler übernimmt einen Verein im deutschen
Ligensystem eines Bundeslands (unterste Kreisklasse bis Bundesliga) und arbeitet sich
über Auf- und Abstiege und Jobangebote hoch: Aufstellung, Taktik,
Transfers, Live-Ticker.

## Tech-Stack
- React 18 + TypeScript (strict) + Vite
- Zustand für den Spielzustand
- Tailwind CSS für das Styling
- Vitest für Unit-Tests
- Keine Server-Komponente, alles läuft im Browser
- Speicherstand in localStorage

## Ordnerstruktur
- src/engine/   Spiellogik ohne React (Match-Engine, Liga, Transfers)
- src/data/     Namenslisten (names.ts: 37 Länder), Startwerte, Konstanten
- src/store/    Zustand-Store
- src/screens/  Bildschirme (Dashboard, Kader, Taktik, Spiel, Tabelle, Markt)
- src/components/ wiederverwendbare UI-Bausteine
- src/types.ts  zentrale Typen

## Regeln
- Spiellogik strikt von der UI trennen: src/engine importiert nie React.
- Zufall nur über einen seedbaren Zufallsgenerator (src/engine/rng.ts),
  damit Spiele reproduzierbar und testbar sind.
- Jede Engine-Funktion bekommt Unit-Tests.
- Vereine und Ligen: echte Namen und Vereinsfarben (Stand 2025/26),
  Wappen selbst gezeichnet – keine echten Logos.
  Unterhalb der Oberliga werden Vereine aus echten Ortsnamen der gewählten Region erzeugt.
- Spieler sind immer erfunden – keine echten Spielernamen.
- Oberfläche auf Deutsch, mobil zuerst (ab 375 px Breite).
- Nach jeder Etappe: npm run test und npm run build müssen fehlerfrei laufen.
- Kleine Commits mit aussagekräftiger Nachricht auf Deutsch.

## Spielregeln
- Ligen (Stufe 1–10): Bundesliga, 2. Bundesliga, 3. Liga, Regionalliga (Nord, Nordost,
  West, Südwest, Bayern), Oberliga (14 Staffeln, z. B. Bayernliga Nord/Süd, Oberliga
  Westfalen, NOFV-Oberliga Nord), darunter fünf Klassen mit den Namen des Landesverbands
  (src/data/verbaende.ts, z. B. Westfalenliga, Landesliga, Bezirksliga, Kreisliga A/B).
  Alle 21 Landesverbände, 51 Regionen (src/data/regions.ts; in Bayern die 7 Bezirke).
  Regionalliga und Oberliga mit echten Vereinen (Stand 2025/26, ohne Gewähr).
- Jeder Verein hat Landesverband und Oberliga. Absteiger aus der 3. Liga gehen in ihre
  Regionalliga (andere Regionalligen = Pool 'extern'), Absteiger aus der Regionalliga
  in ihre Oberliga (andere Oberligen derselben Regionalliga = Pool 'extern-ol').
  Nachrücker der Regionalliga kommen aus diesem Pool, der Oberliga aus allen Regionen
  der Oberliga.
- 14–20 Teams je Liga, Hin- und Rückrunde (Spieltage = 2 × (Teams − 1))
- Nur die eigene Liga wird mit Spielern im Detail gespielt, alle anderen
  über eine Schnellsimulation mit Teamstärke
- Auf- und Abstieg mit Relegation (1./2. und 2./3. Liga),
  zweite Mannschaften höchstens bis zur 3. Liga
- Entlassung bei zu wenig Vertrauen; Jobangebote nach Erfolg oder Entlassung
- Pokale im K.-o.-System mit Verlängerung und Elfmeterschießen: DFB-Pokal
  (64 Teams), Landespokal des Verbands (32; in Bayern Toto-Pokal, sonst z. B.
  Westfalenpokal; Vereine des Verbands von der 3. Liga bis zur Oberliga, bei kleinen
  Verbänden aufgefüllt mit der 6. Klasse), Kreis- bzw. Bezirkspokal (64, 6. Klasse bis
  unterste Klasse). Kreispokalsieger spielt Landespokal, Landespokalsieger DFB-Pokal.
  Zweite Mannschaften sind nicht startberechtigt.
- Europapokal (src/engine/euro.ts): Meisterpokal, Europapokal, Konferenzpokal (eigene
  Namen) mit je 36 Vereinen. Ligaphase mit 8 Spielen (vier Töpfe nach Stärke, je zwei
  Gegner pro Topf, 4 Heim-/4 Auswärtsspiele, keine Duelle desselben Landes), Platz 1–8
  direkt ins Achtelfinale, 9–24 Play-offs, danach Hin- und Rückspiel (Rückspiel beim
  besser Platzierten, Verlängerung und Elfmeterschießen nach Gesamtstand), Finale auf
  neutralem Platz. Termine zwischen den Ligaspieltagen (Finale vor dem letzten).
  Deutsche Plätze: Bundesliga 1–4 Meisterpokal, Platz 5 und DFB-Pokal-Sieger
  Europapokal (sonst rückt der Nächste nach), nächster Platz Konferenzpokal;
  Titelverteidiger: Meister- und Europapokal-Sieger im Meisterpokal,
  Konferenzpokal-Sieger im Europapokal. Europäische Vereine echt (Teilnehmer 2025/26
  plus einige weitere), Länderkontingente wie 2025/26, Spieler erfunden. Prämien,
  höhere Zuschauerzahl und Eintrittspreise; KI-Vereine der eigenen Liga verlieren
  nach Europapokalspielen Kraft.
- Eigene Jugend in drei Jahrgängen: U15 (13–14), U17 (15–16), U19 (17–18), Team-IDs
  `y15-`/`y17-`/`y-<Verein>` (youthIdOf(id, group), youthIdsOf), Ligen `jugend-u15`/
  `jugend-u17`/`jugend` (League.ageGroup), je 10 Teams (Jugend von Vereinen der eigenen
  Liga, A-/B-/C-Junioren, C ohne Bundesliga), Stärke U17 −6, U15 −12 gegenüber der U19.
  Schnellsimulation mit Torschützen je Jahrgang. Jeden Sommer rückt jeder nach Alter in
  seinen Jahrgang (groupOfAge); wer 19 wird und nicht hochgezogen ist, verlässt den
  Verein. Hochziehen ab 15 (PRO_CONTRACT_AGE) = Profivertrag über 3 Saisons.
  setupYouth nutzt einen eigenen Zufall (`jugend:seed:saison:verein`). Neuer Verein:
  85 % der Plätze, mindestens 11 je Jahrgang.
- Sichtungstag (state.youthTrial): Zum Saisonstart stellen sich Kandidaten vor
  (13 meist, 14, selten 15–16), Zahl = 6/9/12/16/20 je Akademiestufe + 2 je
  Jugendscouting-Stufe; Qualität wie Jugendscouting + Akademie × 0,25. Potenzial als
  Spanne um den wahren Wert (± 10/7/5/3 je Scouting-Stufe). Zusagen bis zum 3. Ligaspieltag
  gegen eine Förderprämie (Wirtschaftskraft × 0,0003 × (1 + (Pot − 50)/10), × 1,5 wenn
  umworben, mind. 250 €), nur bei freiem Platz. Umworbene Talente (Chance 5–60 % nach
  Potenzial) gehen je Spieltag mit 30 %, andere mit 2–20 %; nach der Frist gehen alle
  Übrigen, dann füllen Kinder aus dem Breitensport Jahrgänge unter 11 Spielern auf
  (Potenzial −6, nur bis zur Kapazität). Eigener Zufall je Spieltag (`sichtung:…`).
- Jugendakademie (src/engine/academy.ts): Stufen Jugendabteilung, Nachwuchszentrum,
  Leistungszentrum, Nachwuchsleistungszentrum, Jugendakademie mit 36/45/54/64/75 Plätzen
  (für alle drei Jahrgänge), 6/9/12/16/20 Kandidaten beim Sichtungstag
  und +0/0,4/0,8/1,2/1,6 Stärke je Saison für Talente. Ausbau einmalig 5/10/18/30 % des
  der Wirtschaftskraft, Unterhalt je Saison 0,5/1/2/3 %, Rückbau kostenlos. Vereine bringen eine
  Stufe nach Klasse mit (1./2. Liga 3, 3. Liga 2, Regionalliga 1, sonst 0); die Stufe
  gehört zum Verein. Neue Talente kommen nur über den Sichtungstag (und den Breitensport
  nach der Frist). Ein Ausbau besetzt sofort 40 % der neuen Plätze (13–16 Jahre, im Jahrgang
  ihres Alters).
- Abteilungen der Akademie (DEPTS in src/engine/academy.ts, Team.academyDepts): Athletikzentrum
  (ab Stufe 1, +0,3 Stärke je Saison im Schnitt), Torwartschule (ab 2, TW +1 je Saison, bessere
  Torhüter beim Sichtungstag), Sportmedizin (ab 2, Spieler bis 21 fallen 30 % kürzer aus,
  medicalDuration), Partnerschule (ab 2, Förderprämien −30 %, Talente ohne Spielzeit gehen
  seltener), Videoanalyse (ab 3, engere Potenzialspanne, U-Teams +2 Stärke im Spiel), Internat
  (ab 3, 4 Kandidaten mehr, andere Vereine schnappen 40 % seltener zu). Bau einmalig, Unterhalt
  zum Saisonstart (Buchung „Unterhalt Abteilungen …“); ist die Akademie zu klein, ruht die
  Abteilung. Schließen ohne Erstattung.
- Ruf der Akademie (Team.academyRep, src/engine/academyrep.ts, 0–100): Grundwert 10/25/40/55/70
  nach Stufe, Untergrenze Grundwert + 3 je Abteilung. Zum Saisonstart (rateAcademy, nur beim
  selben Verein) Punkte für Eigengewächse mit 10+ Ligaspielen (×2, max 10), A-Nationalspieler
  (×3, max 9), Verkäufe ab 500.000 € (×3, max 6), Jugendtitel (U19 5, U17 3, U15 2; Top 3 +1);
  ohne Erfolge höchstens −4 Richtung Untergrenze, darunter +5. Wirkung beim Sichtungstag
  (repEffects): bessere Kandidaten, +1 Kandidat je 25 Punkte, seltener weggeschnappt.
- Spielzeit: Ab dem 6. Spieltag zählt der Anteil der Jugendspiele (youthPlayShare). Wer unter
  25 % bleibt und nicht bei den Profis mittrainiert (Player.proTraining, ab 15, höchstens 3),
  bekommt im Sommer keine Akademie-Boni und einen Punkt weniger Wachstum, und er geht mit 35 % Chance
  (Partnerschule 15 %). Profitraining gibt +1 Stärke je Saison; beim Aufrücken endet es.
- Ehrentafel (src/engine/graduates.ts, state.graduates): Jedes Eigengewächs wird beim Aufrücken
  eingetragen (Start-, Höchststärke, Einsätze und Tore für den Verein, Länderspiele, Verkauf,
  Karriereende). Ältere Eigengewächse (Player.homegrown) werden nachgetragen. Anzeige im Museum.
- Förderverträge (src/engine/youthfunds.ts, Player.youthDeal): ab 15, bis zur letzten U19-Saison,
  Förderung je Saison 0,015 % der Wirtschaftskraft × (1 + (Potenzial − 50)/10), mindestens 300 €,
  Partnerschule −30 %; erste Saison beim Abschluss, danach zum Saisonstart. Schützen vor Abwerbung
  und vor dem Weggang wegen wenig Spielzeit; enden beim Aufrücken.
- Abwerbung (poachYouth, Sommer vor der Entwicklung, eigener Zufall): Talente ab 14 ohne
  Fördervertrag mit Potenzial über Niveau der Klasse + 14 gehen mit bis zu 40 % (× Ruf, Internat
  0,6) zu einem Verein aus einer höheren Klasse, höchstens zwei je Sommer.
- Ausbildungsentschädigung und Weiterverkauf (src/engine/claims.ts, aus recordTransfer):
  Wechselt ein Eigengewächs bis 23 zwischen zwei anderen Vereinen, zahlt der Käufer je
  Ausbildungssaison 90/60/30/10/5/3/1,5 Tsd. € nach seiner Klasse (vor 16 höchstens 10.000 €).
  Verkauft der Ausbildungsverein, gibt es 15 % vom nächsten Verkauf (Player.sellOn); wer in eine
  nicht simulierte Liga ging, wird mit 20 % je Sommer weiterverkauft (resellGraduates).
- Zuschuss des Verbands (paySubsidy): 1. bis 3. Liga, 0,4/0,8/1,2 % der Wirtschaftskraft ab
  Leistungszentrum. Lizenz für die 1. und 2. Liga nur mit Nachwuchsleistungszentrum (Stufe 4,
  NLZ_ACADEMY in license.ts), sonst Auflage bis zur Winterpause, 3 Punkte Abzug je verfehlter Auflage.
- Jugendwettbewerbe (src/engine/youthcups.ts, state.youthCups, eigene Zufallsquellen): U19 im
  Junioren-Pokal (16 Teams, Runden nach 20/40/60/80 % der Saison; DFB-Junioren-Vereinspokal in der
  1./2. Liga), Endrunde für die ersten zwei der U19- und U17-Liga direkt nach dem letzten Spieltag
  (acht Teams; deutsche, Verbands- oder Kreismeisterschaft), Junioren-Meisterpokal für die U19 von
  Vereinen im Meisterpokal und den deutschen A-Junioren-Meister. Gegner existieren nur als Name und
  Stärke; Tore im Pokal zählen nicht für die Jugendstatistik. Titel bringen Ruf (cupReputation)
  und Erfolge. Jugendticker (youthTicker) auf der Übersicht.
- Derbys (src/engine/rivals.ts, bekannte Derbys in src/data/derbies.ts, state.derbies): Rivalen aus
  bekannten Derbys (Stufe 3), gleicher Stadt im Vereinsnamen (Stadtderby, mit zweiter Mannschaft
  nur Stufe 1), Nachbarorten der Region bei Amateurvereinen (Abstand ≤ 2 in der Ortsliste, Stufe 2)
  und gleichem Landesverband ab der 3. Liga aufwärts (Stufe 1). Wirkung je Stufe: +10 % Zuschauer
  (auch für „volles Haus“), Fanreaktion ×(1 + 0,4 × Stufe), Vorstand ± Stufe. Bilanz und Statistik
  in recordDerby (aus recordUserMatch, also auch im Pokal), Vorbericht vor Lokal- und großen Derbys.
- Trainervertrag (src/engine/coachcontract.ts, state.coachContract): Gehalt nach Klasse und Ruf
  (COACH_SALARY, marketSalary), Laufzeit 1–4 Saisons, Prämien für Aufstieg, Titel und Saisonziel,
  Abfindung als Anteil der Restgehälter bei Entlassung. Verhandeln (negotiateContract): Forderung
  relativ zum Standardangebot (demandIndex) gegen 1 + leverage (Vertrauen, Ruf über dem Üblichen
  der Klasse, Erfolge der letzten Saison); drei Gespräche je Saison, dann Gegenangebot bzw. Abbruch.
  Läuft der Vertrag aus, verlängert der Vorstand zum Saisonende. Neuer Job: neuer Vertrag.
  Das Gehalt belastet die Vereinskasse nicht.
- Privatleben (src/engine/privatelife.ts, Katalog src/data/private.ts, state.privateLife, Seite
  „Privat“): Konto mit Gehalt je Spieltag, Prämien, Abfindungen, Mieten, Unterhalt, Dividenden.
  Immobilien (8 % Nebenkosten, 3 % Makler, Wert ändert sich je Saison), Aktien erfundener Firmen
  (Kurse je Spieltag aus eigener Zufallsquelle `boerse:…`, Ordergebühr, Dividende zum Saisonende),
  Luxusgüter mit Wertverlust. Vermögensverlauf je Spieltag. Keine echten Firmen verwenden.
- Leihberichte (loanReport in src/engine/loans.ts): In der Winterpause gibt es zu jedem
  verliehenen Spieler bis 23 eine Meldung mit Rolle und Einsätzen (geschätzt, wenn der Verein
  nicht im Detail simuliert wird).
- Vereinsgelände (Reiter „Verein“, src/screens/Grounds.tsx, Zeichnung src/components/GroundsMap.tsx):
  Stadion, Trainingsgelände, Jugendakademie, Fanshop, Geschäftsstelle (Sponsor, Trainerstab)
  und Museum zum Antippen; die Zeichnung wächst mit Plätzen und Ausbaustufen.
- Anlagen (src/engine/facilities.ts), je fünf Stufen, sofort fertig, Rückbau kostenlos, die
  Stufe gehört zum Verein (Team.facilities). Trainingsgelände: Ascheplatz, Rasenplatz mit
  Flutlicht, Trainingszentrum, Profi-Trainingszentrum, Hightech-Campus; Trainingswirkung
  +0/15/30/45/60 %, Verletzungsrisiko −0/6/12/18/24 %, Spieler bis 21 mit Luft nach oben je
  Ligaspieltag 0/0,4/0,8/1,2/1,6 % Chance auf +1 Stärke; Ausbau 4/8/15/25 %, Unterhalt
  0,4/0,8/1,5/2,5 % der Wirtschaftskraft. Fanshop: Verkaufsstand, Fanshop, Fanshop mit
  Onlineshop, Fanwelt, Megastore; Umsatz je Saison 0,5/3/6/9,5/13 % der Wirtschaftskraft,
  verteilt auf die Heimspiele der Liga, mal Fanstimmung (1 + (Stimmung − 60)/100, 0,5–1,4;
  Protest ×0,85); Ausbau 4/8/14/22 %, Unterhalt 0,5/1/1,5/2 %. Mitgebrachte Stufen:
  Trainingsgelände 1./2. Liga 3, 3. Liga 2, Regionalliga/Oberliga 1, sonst 0; Fanshop 1./2. Liga
  2, 3. Liga/Regionalliga 1, sonst 0. Unterhalt zum Saisonstart.
- Wirtschaftskraft (Team.economy, früher Gehaltsbudget) skaliert Fernsehgeld bzw.
  Sponsoring, Prämien, Fanartikel und die Kosten in %-Angaben. Sie ist kein Limit mehr.
- Kaderetat (src/engine/etat.ts): Der Vorstand gibt 95 % der erwarteten Einnahmen der
  Saison (Zuschauer bei erwarteter Auslastung, Fernsehgeld/Sponsoring, Hauptsponsor mit
  Zielprämie, Siegprämien bei erwarteter Siegquote, Fanartikel, Platzierungsprämie am
  Saisonziel) abzüglich der laufenden Kosten (Trainerstab, Akademie, Anlagen,
  Jugendscouting) frei. Er wächst sofort mit Stadion, Fans und Sponsor. Regler
  (state.wageShare, 50–100 % in 5er-Schritten, Standard 90 %) teilt ihn in Gehaltsrahmen
  (pro Saison) und Transferrahmen (Ablösen, Handgelder, Leihgebühren der Saison minus
  Verkäufe). Beide Rahmen sind weich: bis 10 % drüber geduldet, darüber verliert der
  Vorstand nach jedem Ligaspieltag 1/2/3 Punkte (Gehälter >10/25/50 % drüber) plus 1 Punkt
  für den Transferrahmen (boardEtatCheck in season.ts, Meldung nur bei steigender Stufe,
  state.etatWarning). Vor Geschäften über dem Rahmen ein Hinweis (frameWarning,
  extensionWarning), gesperrt wird nichts. Schonfrist (state.etatGrace) nach Abstieg oder
  Vereinswechsel: Liegen die übernommenen Gehälter zum Saisonstart über dem Rahmen,
  misst der Vorstand eine Saison lang an ihnen (Etat.wageLimit); neue Gehälter darüber
  hinaus zählen. Die Lizenz prüft gegen 110 % des Gehaltsrahmens.
- Finanzplan (financePlan in etat.ts) ist die einzige harte Grenze: Kontostand minus
  Verbindlichkeiten + erwartete Einnahmen bis Saisonende − Gehälter und Stab bis
  Saisonende + Einnahmen der nächsten Saison − Gehälter weiterlaufender Verträge −
  laufende Kosten (nach dem letzten Spieltag mit der Wirtschaftskraft der neuen Saison).
  Pokal-, Europapokal- und Transfergeld bleiben außen vor. planBlocker sperrt Kauf,
  Vereinslose, Ausstiegsklausel, Leihe, Kaufoption und Verlängerung, wenn der Plan danach
  unter 0 fiele (Zahlung sofort, Gehalt anteilig bis Saisonende und ganz in der nächsten
  Saison; wer spart, darf immer). planRoom: Gehaltsspielraum für einen neuen Spieler.
- Wirtschaftskraft über die Saisons (src/engine/wages.ts, nextSeasonEconomy, geteilt von
  startNewSeason und der Vorschau): Karrierestart und Vereinswechsel 25 % über den
  Gehältern (mindestens Niveau des Vereins; KI-Vereine 12 %). Gleiche Liga: Saisonziel
  erreicht +10 %, verfehlt −2 %, Meisterschaft +5 %, Pokalsieg +5 %, Europapokal +3/+5/+10 %;
  gedeckelt beim Niveau der Spitze der Klasse (Stärke-Obergrenze + 4), ein schon höherer
  Wert wächst nicht weiter. Aufstieg: mindestens +25 % bzw. Niveau der neuen Klasse plus
  Boni ohne Saisonziel. Abstieg: −30 %, mindestens Niveau der Klasse. Meldung mit allen
  Bausteinen, danach die Meldung zum neuen Kaderetat.
- Finanzbildschirm: Kaderetat mit Regler und Rahmen-Balken, Finanzplan, „Gehaltsplanung“
  (src/engine/wageplan.ts, eigenes Modul wegen transfers.ts → wages.ts: frei werdende
  Gehälter, Forderungen der Auslaufenden). Markt: „Gehaltsrahmen frei“ und Finanzplan-Spielraum.
- Verlängern nach dem letzten Spieltag (`nextSeasonView` in wages.ts, `nextEtat` in
  etat.ts): Solange der Saisonabschluss vorliegt (nicht nach Vereinswechsel oder
  Rauswurf), rechnen Hinweis und Finanzplan schon mit der neuen Saison: Gehälter =
  eigene Spieler mit weiterlaufendem Vertrag plus verliehene Rückkehrer (ohne
  Auslaufende, Leihspieler und den Verhandelnden), Gehaltsrahmen = heutiger Rahmen mal
  Verhältnis der Wirtschaftskraft. Anzeige im Saisonabschluss, in den Finanzen und im
  Verhandlungsdialog (NextSeasonBox).
- Alte Spielstände (Version 3): salaryBudget wird economy; eine laufende Umschichtung wird
  für die restlichen Spieltage abgerechnet (Buchung „Umschichtung (alt)“).
- Potenzial: bei eigenen Spielern, U19 und Spielern ab 29 genau bekannt, sonst
  nur als Spanne geschätzt. Ein Scout-Bericht (2 Spieltage, höchstens 3
  gleichzeitig) verrät den genauen Wert.
- Training: Wochenschwerpunkt des eigenen Vereins (Ausgewogen, Kondition, Taktik,
  Spielvorbereitung, Talentförderung), wirkt nach jedem Ligaspieltag und im Spiel.
  Außer „Ausgewogen“ hat jeder Schwerpunkt Vor- und Nachteile; KI-Vereine trainieren ausgewogen.
- Stadion: Ausbaugrenze je Spielklasse (Bundesliga 80.000, 2. Liga 60.000, 3. Liga
  35.000, Regionalliga 12.000, Oberliga 5.000 … Kreisklasse 500; ein größeres
  Stadion nach einem Abstieg bleibt, ausgebaut wird erst wieder darunter bzw. nach
  dem Aufstieg). Stufen: Zusatztribüne (+10 % bzw. 4 % der Grenze, 3 Spieltage),
  Neue Tribüne (+25 % bzw. 10 %, 6), Großer Umbau (+50 % bzw. 25 %, 12) – jeweils das
  Größere, gleich große Stufen nur einmal – und Stadionneubau bis zur Grenze (wenn
  noch ≥ 40 % fehlen; 24 Spieltage, je Platz 15 % günstiger, das alte Stadion
  bleibt ganz nutzbar). Kosten je Platz = 60 × Normalpreis der Klasse, Bauzeit in
  Ligaspieltagen (Sommerpause zählt 6), sonst 15 % der Plätze gesperrt.
  Selbst ausgebaute Plätze zählen nicht für Fernsehgeld und Grundsponsoring.
- Zuschauer: Nachfrage = Fans der Klasse^0,5 × Vereinspotenzial^0,5 × 1,1 × Tabelle ×
  Gegner × Preis (× Fanstimmung beim eigenen Verein). Das Vereinspotenzial folgt dem
  Ansehen über alle Klassen (mittleres Ansehen einer Klasse = deren Fans, logarithmisch
  dazwischen), daher bringt jeder Aufstieg mehr Zuschauer. Das Ansehen nähert sich
  jede Saison um 25 % der Mannschaftsstärke an (dazu Tabellenplatz ±3, Auf-/Abstieg ±2,
  volles Haus +1). Bundesliga: Spitzenverein auf Platz 1 > 70.000.
- Eintritt: fünf Preisstufen (60–150 % des Normalpreises der Klasse); Nachfrage
  sinkt mit dem Preis (Elastizität 0,8). Ab 90 % erwarteter Auslastung +2 %
  Mannschaftsstärke bei Heimspielen, volle Saison steigert das Ansehen.
- Hauptsponsor: vor jeder Saison drei Angebote (Festbetrag, Siegprämie, Zielprämie),
  bei erwarteter Siegquote gleich viel wert; ohne Wahl gilt ab dem 1. Spieltag der Festbetrag.
  Sponsorennamen sind erfunden.
- Nebensponsoren (src/engine/sponsors.ts, state.sideDeals / state.sideOffers): sechs
  Werbeflächen – Stadionname, Banden, Ärmel, Ausrüster, Trainingsanzug, VIP-Logen. Jede
  steht für einen Anteil am Fernsehgeld/Sponsoring (SIDE_SHARE in finance.ts: 10/6/5/5/2/4 %),
  den ohne Vertrag die Liga pauschal zahlt; ein Vertrag ersetzt ihn (sideCut). Je freie
  Fläche zwei Angebote zum Saisonstart (eigener Zufall, Wert 0,85–1,6 × Anteil, ±6 %):
  Stadionname 3 oder 5 Saisons (1,6 bzw. 1,45 ×, Fanstimmung −4, ab Ansehen 60 −7, neuer
  Stadionname, danach wieder der alte), Banden je Zuschauer im Liga-Heimspiel, Ärmel fest
  (wahlweise mit Aufstiegsprämie 0,8 × Anteil), Ausrüster fest + Fanartikel +25 % bzw. +5 %,
  Trainingsanzug fest, VIP je Heimspiel (halb fest, halb nach Auslastung). Feste Beträge
  laufen unverändert über Auf- und Abstieg; die laufende Saison zählt als erste, gezahlt wird
  je Ligaspieltag (eine Buchung „Nebensponsoren“). Kaderetat (forecastFrom) rechnet die
  Verträge ein. Vereinswechsel beendet sie. Ältere Spielstände bekommen beim Laden Angebote.
- Kondition (src/engine/fitness.ts): Frische 0–100 je Spieler, sinkt im Spiel
  (Pressing, Spielstil), Erholung bis zum nächsten Ligaspiel 50 % der Lücke, nach
  einem Pokalspiel nur 30 % (jüngere schneller, Training Kondition ×1,25,
  Spielvorbereitung ×0,85). Winter- und Sommerpause machen alle frisch. Frische
  wirkt auf die Stärke (80–100 %) und das Verletzungsrisiko; die KI rotiert über
  die Aufstellung. Unter 70 % gilt ein Spieler als müde.
- Noten (src/engine/grades.ts): wie im kicker von 1 bis 6 in halben Schritten, ab
  30 Minuten Einsatz; Ergebnis, Tore, Vorlagen, Paraden, Gegentore, Zu-null, Karten,
  Stärke und etwas Zufall; Schnitt 3,5. Ligaspiele zählen für den Saisonschnitt
  (auch in den Karrieredaten), Pokalnoten nur im Spielbericht.
- Statistik: Bilanz des Trainers über Liga und Pokal (Elfmeterschießen zählt als
  Unentschieden), Ligaserien, Rekordspiele, Spieler des Spieltags (beste Note, bei
  Gleichstand Tore und Vorlagen), Elf der Saison (4-3-3, Notenschnitt, mindestens 40 % der Spiele),
  ewige Tabellen aller Ligen seit Spielbeginn, Karrieredaten je Spieler
  (Saison, Verein, Einsätze, Tore, Vorlagen, Notenschnitt; U19 eingeschlossen).
- Spielervergleich (src/engine/compare.ts, src/components/PlayerCompare.tsx): aus jeder
  Spielerkarte („Mit anderem Spieler vergleichen“), Auswahl aus eigenem Kader samt U19 oder der
  ganzen Liga samt Vereinslosen, nach Mannschaftsteil und Name. Werte, laufende Saison und
  Karriere nebeneinander; der bessere Wert fett mit ▲ (nicht nur Farbe), neutral bei Alter,
  Marktwert, Gehalt und Vertrag; geschätztes Potenzial nur ohne Überschneidung der Spannen.
- Entwicklungskurve: zum Saisonwechsel werden Stärke und Marktwert jedes Spielers
  festgehalten (Player.growth, vor Entwicklung und Alterung); die Spielerkarte zeigt
  Stärke oder Marktwert als Linie (nie zwei Achsen) mit dem aktuellen Stand und eine Tabelle.
- Spielerentwicklung (src/engine/development.ts, src/components/DevelopmentCard.tsx): eigener Kader und U19
  werden nach jedem Ligaspieltag festgehalten (Player.dev = [Spieltag, Stärke, Marktwert, Form, Moral,
  Note oder 0], nur laufende Saison, Spieltag 0 = Saisonstart nach der Sommerentwicklung; zum Saisonstart
  für alle gelöscht und neu begonnen, entlassen wird nichts geschrieben). Spielerkarte → Entwicklung:
  „Diese Saison“ (Stärke, Marktwert, Form, Moral, Note je Spieltag; U19 nur Stärke und Marktwert) oder
  „Je Saison“ (Player.growth). Übersicht als Hantel-Diagramm (Ring = Start, Punkt = jetzt, eine Achse),
  Profis/U19, Stärke/Marktwert, Tabelle: am Saisonende, in Statistik → Saison und zu Saisonbeginn bis
  Spieltag 3 die Entwicklung im Sommer (Ende der Vorsaison laut Player.growth bis Spieltag 0).
- Saisonvorschau (src/engine/preview.ts, src/components/PreviewCard.tsx): zum Karriere- und
  Saisonstart (nach dem Sommerfenster) gespeichert (GameState.preview) und als Meldung verkündet.
  Getippte Reihenfolge der eigenen Liga = Mannschaftsstärke + Zufall (Normalverteilung, σ 1,5,
  eigener Seed je Saison und Liga, ohne den Spielzufall zu verbrauchen). Drei Favoriten,
  Abstiegskandidaten = feste Abstiegsplätze (2–4), Geheimtipp = größte Luft nach oben (Ø Potenzial
  der 14 größten Talente minus Ø Stärke der besten 14) unter den Plätzen hinter den Favoriten mit
  Abstand zur Abstiegszone. Abgleich ab dem 1. Spieltag (Tabelle → Saisonvorschau, mit ganzer
  Prognose), kompakt im Dashboard bis Spieltag 3, Rückblick am Saisonende. Ältere Spielstände ohne
  Prognose bekommen sie nachträglich nach aktueller Stärke (ohne Rückblick).
- Saisonverlauf (src/engine/trends.ts, Diagramm src/components/TrendChart.tsx): Tabellenplatz,
  Kontostand, Zuschauer und Fanstimmung je Ligaspieltag der laufenden Saison (Statistik → Saison,
  Kontostand auch in den Finanzen). Platz aus dem Spielplan, Kontostand rückwärts aus den
  Buchungen (Stand minus Buchungen späterer Spieltage), Zuschauer aus den Heimspielen; nur die
  Stimmung wird mitgeschrieben (FanState.trend, Spieltag 0 = Saisonstart, zwei Saisons).
  Bezugslinien: Saisonziel, Kontostand zum Saisonstart, Stadionplätze, Protestgrenze.
  Eine Achse, Linie 2 px, Fadenkreuz mit Tooltip, Pfeiltasten, Tabellenansicht.
- Vereinsmuseum (src/engine/museum.ts) für jeden Verein, den der Spieler trainiert hat:
  Titel (Meisterschaft, Pokal, Europapokal) und Aufstiege aus den Saisonbilanzen (ohne
  Saisons mit Entlassung), Chronik, Vereinslegenden nach Ligaeinsätzen und Toren. Legenden
  werden zum Saisonwechsel aus den Karrieredaten fortgeschrieben (je Verein die 30 mit den
  meisten Einsätzen und die 15 besten Torschützen) und bleiben nach dem Karriereende erhalten.
- Fans (src/engine/fans.ts): Stimmung 0–100 nur beim eigenen Verein (fehlt = 60). Ligaspiel:
  Sieg +3, Niederlage −3, Überraschung nach Stärke bis ±2, ab drei Toren Abstand ±1, bei
  Heimspielen Preisstufe +1/+0,5/0/−0,6/−1,2; danach 4 % zurück zur Mitte. Pokal: weiter +2,
  Titel +6 (Europapokal +10), Aus −1, gegen eine tiefere Klasse −4; Europapokal-Ligaphase
  Sieg +2, Niederlage −1. Saisonwechsel: Meister +8, Aufstieg +10, Abstieg −12, sonst
  Saisonziel +3/−4, dann 30 % zur Mitte. Transfers: Publikumsliebling verkauft −15 (läuft sein
  Vertrag aus −8), Leistungsträger (Top 3) −4, Neuzugang stärker als der Beste +4, mindestens
  so stark wie der Drittbeste +2; Eigengewächs hochgezogen +1. Wirkung: Zuschauernachfrage
  ×(1 + (Stimmung − 60) × 0,4 %) und Vorstand (Stimmung − 60)/80 je Ligaspieltag (in ganzen
  Punkten, Rest wird gesammelt). Unter 25 Fanprotest (Zuschauer −8 %, Vorstand −1 je
  Spieltag), vorbei ab 35. Publikumsliebling wird berechnet, nicht gespeichert: ab 15
  Ligaeinsätzen für den Verein (Eigengewächs ab 5), Einsätze, Tore, Saisons, Eigengewächs,
  Notenschnitt. Fantag einmal je Halbserie: 1,5 % der Wirtschaftskraft (mindestens 1.000 €),
  +8 Stimmung. Beim Jobwechsel beginnen die Fans des neuen Vereins bei 60.
- Trainerprofil (Menü → Trainerprofil, src/screens/Coach.tsx) und Ruf (src/engine/reputation.ts),
  der eigene Ruf wird nicht gespeichert: Ruf 0–100 = Grundruf der aktuellen Klasse (Stufe 1–10:
  46/38/31/25/20/15/11/7/4/2) plus jede abgeschlossene Saison, gealtert mit 0,8 je Saison zurück.
  Je Saison mal Klassenfaktor (geometrisch von ×0,18 in Stufe 10 bis ×2,5 in der Bundesliga):
  Meister +6, Aufstieg +5, Abstieg −4, Saisonziel ±2 (ohne Meister/Aufstieg), Pokalsieg +2,5
  (DFB-Pokal fest +10), Europapokal Ligaphase +1, K.-o.-Runde +3, Sieg Meister-/Europa-/
  Konferenzpokal +20/+14/+10; Entlassung −(2 + 3 × Faktor). Über 70 gestaucht
  (70 + 30 × (1 − e^(−(x−70)/30))), Grenze nach der höchsten bisher trainierten Klasse
  (Stufe 1–10: 100/75/62/52/45/40/35/30/26/22). Stufen: Unbekannt, Lokale Größe (12),
  Regional bekannt (25), Angesehen (40), Renommiert (55), Toptrainer (70), Trainerlegende (85).
  Jobangebote nach Erfolg: Vereine bis zu zwei bzw. drei Klassen höher, wenn der Ruf den Grundruf
  dieser Klasse um 3 übertrifft; ab Grundruf der eigenen Klasse + 12 ein Angebot mehr (höchstens 4).
  Lebenslauf aus den Saisonbilanzen (Stationen, Ligen, Titel, Auf-/Abstiege, Entlassung).
- Trainerkarussell (src/engine/coaches.ts, gespeichert in state.coaches/coachMoves; ältere Stände
  erzeugen die Trainer aus den Vereinen): erfundene Trainer je Verein (Name und Alter fest aus der
  Vereins-ID; Startruf aus Stärke, Alter und Erfahrung, die drei stärksten Bundesligisten mit
  Stars) plus 16 vereinslose. Ruf wie der eigene aus den Ergebnissen ihres Vereins (Saisonziel nach
  Stärke-Rang). Entlassung während der Saison ab dem 8. bis 3. letzten Spieltag (Abstiegszone und
  ≥ 3 Plätze unter der Erwartung, 8 % je Spieltag, 6 Spieltage Schonfrist, einmal je Saison), im
  Sommer nach Abstieg 55 %, klar verfehltem Ziel 40 %, knapp verfehltem 12 %. Ruhestand ab 64
  (25 % + 10 % je Jahr, ab 70 sicher). Neubesetzung von oben nach unten: bester vereinsloser
  Trainer (Klasse −1 bis +2), im Sommer auch Abwerbung aus 1–2 Klassen tiefer nach guter Saison;
  sonst ein neuer junger Trainer. Dein neuer Verein: Der bisherige Trainer muss gehen; nach deiner
  Entlassung während der Saison bekommt dein Verein sofort einen Nachfolger. Rangliste mit
  Ansichten Gesamt/Profis (Stufe 1–3)/Meine Liga/Verband, Titeln und ▲▼ durch die letzte Saison;
  Wechsel im Transferticker (Trainerkarussell) und als Meldung für Vereine der eigenen Liga.
- Erfolge (src/engine/achievements.ts, 162 in zehn Gruppen) werden nach jedem Spieltag,
  zum Saisonstart, beim Jobwechsel und beim Hochziehen geprüft; ohne Verein wird nichts
  freigeschaltet. Titel und Aufstiege zählen nur in Saisons ohne Entlassung; Saisonbilanzen
  (unbesiegt, Festung, Punkteschnitt, Überschuss) nur, wenn der Trainer alle Ligaspiele der
  Saison betreut hat (stats.seasonGames). Kader, Stadion und Finanzen zählen nur, was in der
  eigenen Amtszeit passiert: Ausbau über eine Platzmarke (stadium.built), Spieler wird
  Weltklasse (Stärke 85 überschritten), Nominierung für die A-Nationalmannschaft – ein Start
  bei einem großen Verein schenkt außer der Spielklasse nichts. Zähler in ManagerStats:
  Hattricks, Jokertore, Last-Minute-Siege (Siegtor ab der 88. Minute), Zu-null-Serie,
  Heim-/Auswärtsbilanz der Saison, Transfers (recordTransfer zählt eigene Käufe, Verkäufe,
  Leihen, Ablösefreie; Neuzugänge von Saisonende zu Saisonende), Entwicklung zum Saisonstart,
  Nominierungen. Eigengewächse tragen player.homegrown (Vereins-ID). Zähl-Erfolge haben
  progress für den Fortschrittsbalken; unlockAchievements rechnet Tabelle, Kader und
  Trainerrangliste je Prüflauf nur einmal (memo).
- Moral (src/engine/morale.ts): 0–100 nur für eigene Spieler (fehlt = 60), wirkt
  auf die Stärke (−3 bis +2 %). Rolle im Kader: Stammspieler = Ideal-Elf der
  Formation, Rotation bis zum 1,6-Fachen der Plätze im Mannschaftsteil, sonst
  Ergänzung. Nach jedem Ligaspiel zählen Spielzeit gemessen an der Rolle, Ergebnis
  und Note; die Moral pendelt langsam zur Mitte (Winterpause 25 %, Sommerpause 50 %).
  Unter 25 bittet ein Spieler um die Freigabe (verlängert nicht, bekommt öfter
  Angebote, abgelehnte Angebote ärgern ihn), ab 40 zieht er die Bitte zurück.
  Neuzugänge starten mit 65, hochgezogene Talente mit 70.
- Pressekonferenz (src/engine/press.ts): nach jedem Ligaspieltag ein bis zwei Fragen
  (Ergebnis bzw. Serie, dann Wechselwunsch, unzufriedener Spieler, Vorstandsdruck
  oder nächster Gegner) mit je drei Antworten. Wirkung auf Moral, Vorstand oder
  Geldstrafe (Schiedsrichterkritik). Ankündigungen (Sieg, Außenseiter, Serie hält,
  Einsatzchance in zwei Spielen ab 30 Minuten) werden nach den Spielen geprüft.
  Unbeantwortete Fragen verfallen mit dem nächsten Spieltag.
- Vertragsverhandlung: Mindestforderung = Marktgehalt × Moral (−8 bis +16 %) ×
  6 % je Saison Abstand zur Wunschlaufzeit, nie unter dem bisherigen Gehalt (ab 30
  Jahren bis zu 20 % darunter, wenn das Marktgehalt gesunken ist). Der
  Berater fordert 5–13 % mehr (fest je Spieler und Saison). Angebot ab der
  Mindestforderung angenommen, ab 92 % Gegenforderung, sonst Absage; nach drei
  gescheiterten Angeboten Abbruch bis Saisonende. Erfolg hebt die Moral.
- Laufzeiten (src/engine/transfers.ts): Verträge laufen höchstens 5 Saisons
  (Restlaufzeit plus Verlängerung) und nie über das 36. Lebensjahr hinaus.
  Verlängern geht ab 2 Saisons Restlaufzeit. Wunschlaufzeit: ab 30 Jahren 3,
  junge Talente (≤ 23, Potenzial ≥ 6 über Stärke) 2, sonst 3 oder 4. Beim Kauf,
  bei Vereinslosen und beim Ziehen einer Klausel wählt der Nutzer 1–5 Saisons;
  das Gehalt (Marktgehalt + 10 %) steigt um 6 % je Saison Abstand zum Wunsch.
  Ohne Angabe (KI-Wechsel, Kaufoption) 3 Saisons zum Wunschgehalt.
- Trainerstab (src/engine/staff.ts): Co-Trainer, Torwarttrainer, Physiotherapeut,
  Chefscout in den Stufen Solide/Erfahren/Spitzenkraft; ohne Mitarbeiter gilt der
  Grundwert. Jahresgehalt 1,2/2,8/5 % der Wirtschaftskraft, je Ligaspieltag gebucht.
  Je Stufe: Co-Trainer +0,6 % Stärke und 25 % mehr Trainingswirkung; Torwarttrainer
  +2,5 % Torwartstärke und Entwicklung der Torhüter; Physio −10 % Verletzungen,
  −15 % Ausfallzeit, +8 % Erholung; Chefscout +1 Scout, ab Stufe 2 Bericht nach
  einem Spieltag, Schätzspanne −2. Bei einem Jobwechsel bleibt der Stab beim Verein.
  Jugendtrainer (60 % Gehalt): je Stufe 25 % Chance auf +1 Stärke je Talent und Saison,
  Jugendteams +1 (Liga und Wettbewerbe).
- Vereinschronik (src/engine/chronicle.ts, Bildschirm 'chronik'): clubChronicle leitet
  den Zeitstrahl ab aus Saisonbilanzen (Amtsantritt, Titel, Auf-/Abstieg, Pokal,
  Europa, Torjäger ≥ 20, Punkterekord ≥ 60, Trennung/Wechsel), transferLog
  (Rekordeinkauf/-verkauf ab 100 Tsd. € während der Amtszeit), Erfolgen (je Saison
  zusammengefasst), Rekordspielen und dem Szenario. Was sich nicht ableiten lässt,
  landet über addMilestone (src/engine/milestones.ts, ohne Importe) in
  state.milestones (max. 400): Stadionausbau, Anlagen, Akademie, U23-Gründung,
  Rückkehr einer Legende. Gewicht 1–3 für die Filter; shareSelection wählt die
  Einträge fürs Bild. src/components/chronicleImage.ts zeichnet das PNG
  (1080 × 1350, Canvas, Wappen als serialisiertes SVG); geteilt per Web Share API
  mit Datei, sonst Download.
- Szenarien und Schwierigkeitsgrade (src/engine/scenarios.ts): state.difficulty
  (leicht/normal/schwer) wirkt auf Startkapital (×1,5/×0,6), Verluste an
  Vorstandsvertrauen (×0,6/×1,4, boardAfterMatch) und die Mannschaftsstärke im Spiel
  (cohesion ×1,04/×0,96 in buildMatchSide). 13 Szenarien mit Startbedingung
  (Spielklassen, Rang in der Liga), Setup (Schulden, Investor, Punktabzug …), Ziel und
  Frist je Schwierigkeit; state.scenario (ScenarioRun) hält Verein, Frist und Status.
  checkScenario läuft nach jedem Spieltag (vor den Erfolgen), zum Saisonstart und beim
  Jobwechsel: geschafft, sobald check() done meldet; gescheitert bei Frist, Entlassung,
  Vereinswechsel oder check().failed. Danach geht die Karriere frei weiter.
  Regel „Nur Eigengewächse“ in src/engine/scenariorules.ts (signingRule, ohne Importe),
  geprüft in buyBlocker, loanInBlocker, preContractBlocker und signAbroadBlocker.
  Spielstandübergreifender Fortschritt (src/engine/scenarioprogress.ts) liegt unter
  dem eigenen Schlüssel `kick-manager:szenarien` (src/store/storage.ts), NICHT im
  Spielstand: je Versuch (runId = seed:szenario:schwierigkeit) ein Eintrag, Status
  steigt nur (laeuft → gescheitert → geschafft). Sterne 1/2/3 je bestem
  Schwierigkeitsgrad, Gesamtfortschritt mit Rängen. Der Store gleicht nach jeder
  Änderung von game.scenario ab.
- Auslandsscouting (src/engine/abroad.ts, Länder in src/data/abroad.ts): Reisen kosten
  0,4 % der Wirtschaftskraft × Länderfaktor (Ledger 'scouting'), dauern 2–5 Spieltage
  (Chefscout ab Stufe 2: −1), gleichzeitig 1 + Chefscout-Stufe. Schwerpunkt Talente /
  Schnäppchen / Verstärkung, optional Position. Der Bericht bringt 3 + Stufe Spieler
  (state.abroad.finds, NICHT in state.players) mit Spannen für Stärke/Potenzial
  (Breite 3 + Ferne − Stufe), Ablöse (Marktwert × Länderpreis × Schwerpunkt) und Gehalt.
  Verpflichten nur im Transferfenster (movePlayer, TransferRecord.fromName), Moral je
  Eingewöhnung niedriger. Je Spieltag 5 % (große Talente 8 %) Konkurrenz; Berichte gelten
  bis zum Ende des nächsten Transferfensters. Eigener Zufall `ausland:…`. Offene Reisen
  liefern in der Sommerpause; beim Jobwechsel verfallen Reisen und Berichte.
- Zweite Mannschaft U23 (src/engine/second.ts): gegründet für 4 % der Wirtschaftskraft,
  Spielbetrieb 2,5 % je Saison (Ledger 'u23'). U23-Spieler bleiben Vereinsspieler
  (Vertrag, Gehalt, Verkauf) mit `Player.u23 = Vereins-ID`; squadOf() und teamRating()
  lassen sie weg (clubPlayers() nicht), sie zählen nicht zur Kadergrenze. Max. 24, höchstens
  3 über 23, Profikader bleibt ≥ 18. U19-Talente können direkt in die U23 (promoteYouth
  mit toSecond). Liga kind 'u23' („U23-Runde {Liga}“): eigene U23 + zweite Mannschaften der
  Vereine der eigenen Liga (Teams mit youthOf, Stärke Liga-Mittel − 25 % des Abstands zu 10), eigener
  Zufall (`u23:…`), Saisonwechsel: closeSecondSeason vor dem Spielplan, newSecondSeason
  nach setupYouth. U23-Einsätze zählen für die Entwicklung; junge Stammspieler (≥ 9 Spiele,
  ≤ 23) bekommen mit 35 % +1. Beim Jobwechsel bleibt die U23 beim alten Verein.
- Vereinslegenden (src/engine/legends.ts): Ehemalige mit ≥ 40 Spielen aus dem Museum (nach
  dem Karriereende) und drei erfundene Vereinsikonen je Verein (fest aus dem Seed, Rng
  `legenden:…`) kommen als Co-Trainer, Chefscout, Jugendtrainer oder (Torhüter)
  Torwarttrainer zurück. Stufe nach Einsätzen/Toren, 25 % weniger Gehalt, Fans +4;
  eine Legende entlassen kostet 3 Punkte Stimmung. StaffMember.legendId markiert sie.
- Transferticker (src/engine/market.ts): Jeder Wechsel wird festgehalten. In der
  Sommer- und Winterpause wechseln Spieler zwischen den KI-Vereinen der eigenen Liga
  und in höhere Klassen; Topwechsel der zwei höchsten anderen Klassen nur im Ticker
  (erfundene Spieler, keine Buchungen). Zwei Spieltage vor den Fenstern entstehen
  Gerüchte, 60 % davon werden wahr; Gerüchte über eigene Spieler führen eher zu
  Angeboten des genannten Vereins. Gespeichert werden laufende und letzte Saison.
- Leihgeschäfte (src/engine/loans.ts, am Spieler als player.loan): nur im offenen
  Transferfenster und immer bis Saisonende. Ausleihen: Ersatzspieler (nicht in der
  besten Elf) anderer Vereine der eigenen Liga; Leihgebühr 8 % des Marktwerts × Rest der
  Saison (mind. 500 €), Gehalt zahlt der eigene Verein; mit Kaufoption kostet die Leihe
  das 1,5-Fache, die Option liegt bei 115 % des Marktwerts (mind. Forderung) und gilt bis
  zum Start der neuen Saison (Erinnerung zum Saisonende), dann 3-Jahres-Vertrag. Höchstens
  3 Leihspieler. Leihspieler sind nicht zu kaufen, zu verkaufen oder zu verlängern und
  bleiben beim KI-Markt außen vor. Verleihen: 3 Interessenten aus der eigenen oder bis zu
  zwei Klassen tieferen Liga, in denen der Spieler Stamm (Stärke ≥ Teamstärke + 1) oder
  Rotation (−3 bis 0) wäre; Gebühr 4 % (tiefere Klasse die Hälfte), der andere Verein
  zahlt Gehalt. Höchstens 5 verliehen, Kader bleibt ≥ 18, zwei Torhüter. Bei Vereinen
  ohne Spielerdaten bekommt er beim Saisonwechsel Einsätze gutgeschrieben (Stamm 80 %,
  Rotation 45 %, sonst 15 % der Spieltage ab Leihbeginn). Zur neuen Saison (vor Auf-/
  Abstieg) kehren alle zurück; die Saison der Leihe steht in den Karrieredaten beim
  ausleihenden Verein, ihre Einsätze zählen für die Entwicklung (≥ 9 = Stammspieler).
- Herkunft und Namen (src/engine/origin.ts, Listen in src/data/names.ts): neue Spieler
  bekommen player.nation (Länderkürzel) und, wenn die Familie aus einem anderen Land stammt,
  player.origin. Ausländeranteil je Spielklasse 50/35/24/16/11/8/7/6/5/5 % (Liga 1–10),
  Länder nach PRO_WEIGHTS (Liga 1–3) bzw. AMATEUR_WEIGHTS; 27 % der Deutschen haben Wurzeln
  (ROOTS_WEIGHTS, Türkei vorn), Nachname von dort, Vorname zu 65 % auch. Trainer und
  Mitarbeiter: meist Deutsche mit älteren Vornamen, ausländische Trainer 30/15/10/4 %.
  Genau zwei Zufallszahlen aus dem Hauptstrom je Name (wie früher Vor- und Nachname), der
  Rest in einem eigenen Zufall – sonst ändert sich jeder Spielverlauf. RESERVED_NAMES
  verhindert echte Personen (dann neu ziehen); Nachnamen bekannter Profis nicht in die
  Listen. Europapokal-Gegner: Namen ihres Landes (names.ts, sonst Sprachraum in europe.ts).
  Namenssuche mit foldText (query.ts): ohne Akzente, ı→i, ł→l, ø→o, ß→ss.
- Nationalspieler (src/engine/nations.ts, am Spieler als player.intl): Nationalität aus
  player.nation (37 Länder); alte Spielstände ohne nation: fest aus der ID, Deutschland 82 %,
  Österreich 9, Schweiz 6, Luxemburg 2, Liechtenstein 1. Schwellen (Stärke) A/U21/U19:
  GER 80/65/58 (U19 auch Potenzial 84), AUT 72/58/52 (77), SUI 73/59/53 (78),
  LUX 55/45/40 (62), LIE 43/35/31 (50), übrige Länder A-Schwelle von 83 (FRA, BRA) bis 62
  (KOS), U21 15 und U19 22 darunter, U19-Potenzial A + 4; U21 bis 21, U19 bis 19 Jahre. Je Land und Auswahl die Stärksten (A/U21 23, U19 20), Junioren höchstens
  4 (U21) bzw. 3 (U19) je Verein; nur Spieler der eigenen Liga und der eigenen U19, Verletzte
  nicht. Länderspielpausen nach 10/24/36/76 % der Spieltage (nie zur Winterpause, eigener
  Zufall je Pause): 2 Spiele, Einsatzchance 45 % + 6 % je Punkt über der Schwelle (max. 90 %),
  Tore je nach Position, 2,5 % Verletzung je Einsatz (1–4 Spiele). Wer spielt: Frische
  100 − 9 je Einsatz − 0..6, Moral +3 (Debüt +6). Profis (1.–3. Liga), die nicht reisen, sind
  danach frisch; Verletzte aller Ligen verpassen ein Spiel weniger. Marktwert (playerValue in
  value.ts): +1 % je A-Länderspiel (max. 25 %), +0,4 % je Junioren-Länderspiel (max. 8 %).
  Gerade Jahre: WM (Jahr % 4 = 2, Länder mit A-Schwelle ≥ 69) bzw. EM (UEFA, ≥ 64) nach
  der Saison für A-Spieler (3–7 Spiele), zur neuen Saison mit Frische 82.
- Ausstiegsklauseln (src/engine/clauses.ts, am Spieler als player.releaseClause): Im
  Vertragsgespräch wahlweise 3×/2×/1,5× Marktwert für 5/10/15 % weniger Gehalt (auch unter
  dem bisherigen); ein neuer Vertrag ohne Klausel streicht die alte, ein Wechsel ebenso.
  Beim Öffnen jedes Fensters (Sommer nach dem KI-Markt, Winterpause) zieht ein Verein der
  gleichen oder bis zu zwei Klassen höheren Liga mit genug Geld die Klausel mit Chance
  (2,5 − Klausel/Marktwert) / 2, max. 75 % (eigener Zufall je Fenster, nie unter 18 Spieler).
  KI-Spieler der eigenen Liga haben zu 20 % eine Klausel (1,8–3× Marktwert, fest je
  Spieler, vergeben bei Karrierestart und Saisonwechsel); du kannst sie im offenen Fenster
  ziehen – auch bei Stammspielern, der Verein kann nicht ablehnen.
- Vereinslose: Nach dem Sommermarkt der KI gibt es mindestens FREE_AGENT_MIN = 12 (sonst
  werden passende nachgeneriert, eigener Zufall), höchstens FREE_AGENT_MAX = 40.
- Ligaprognose (src/engine/forecast.ts): forecastSim spielt die offenen Spiele der eigenen
  Liga ab der aktuellen Tabelle (mit Punktabzügen) per quickScore durch, 1000 Läufe
  (FORECAST_RUNS); je Lauf schwankt jede Stärke um normal(0, 2 × Anteil offener Spiele).
  Sortierung wie compareRows (Punkte, Differenz, Tore, Name). Ergebnis: Wahrscheinlichkeit
  je Endplatz, Ø Platz und Ø Punkte; Zonen (forecastZones): Meister, Meisterpokal (1. Liga,
  Plätze bis GERMAN_SLOTS.meister), Aufstieg, Relegation, Abstieg nach zoneOf. Eigener Zufall
  je Spieltag (reproduzierbar). Die Oberfläche (components/Forecast.tsx) rechnet in
  12-ms-Häppchen und merkt sich das Ergebnis je Spielstand (WeakMap); Anzeige in der
  Saisonvorschau, unter der Tabelle der Übersicht (ab Spieltag 4) und als Liste aller
  Vereine mit Verteilungsstreifen und aufklappbaren Prozenten je Platz.
- Vorabverträge (src/engine/precontract.ts, state.preContracts / state.preInterest): Ab der
  Winterpause (season.played ≥ winterBreak) bis zum Start der neuen Saison dürfen Spieler mit
  auslaufendem Vertrag (contractYears 0) für die neue Saison unterschreiben – ablösefrei.
  Eigenes Angebot an fremde Spieler: Mindestgehalt = newSalary × Laufzeitfaktor × Ansehen
  (fremder Verein größer: bis +15 %) × Laune; Berater fordert 5–13 % mehr; Gegenforderung ab
  92 %, nach drei Absagen Schluss (wie Verlängerungen, contractTalks). Handgeld (15 % MW)
  sofort, Gehalt erst ab Sommer (planBlocker mit salaryNext); Sperren: Star (≥ 10 über eigener
  Stärke), Kader der neuen Saison voll (nextSquadSize ≥ 30), Karriereende. KI-Vereine: nach
  jedem Ligaspieltag ab der Winterpause meldet sich mit 4 % × (stark 1,5 / schwach 0,4) ×
  (≤ 29 J. 1,2 / sonst 0,7) × (wechselwillig 3) ein Verein (±2 Klassen, Stärke passend) für
  einen eigenen Auslaufenden (< 34 J.) mit Gehalt 110–125 % (max. aus Gehalt und
  salaryFor). Frist 3 Spieltage (wechselwillig 1, höchstens bis Saisonende); wer bis dahin
  nicht verlängert, unterschreibt dort. Verlängern kostet mindestens das Gegenangebot
  (contractAsk/offerContract mit rivalSalary). Vorabverträge sperren Kauf, Klausel, Leihe,
  KI-Markt und Angebote; nextSeasonPayroll zählt Zugänge mit. Beim Saisonstart (nach
  closeCareerSeason/updateLegends, vor Karriereende und Verträgen) wechseln alle; offene
  Anfragen gelten als unterschrieben. Eigener Zufall je Spieltag (hashSeed), damit der
  übrige Ablauf unberührt bleibt. Kader höchstens 30 Spieler (MAX_SQUAD). Zu Spielbeginn
  laufen Verträge 0–4 weitere Saisons (0 = endet nach der ersten Saison).
- Lizenz und Verbindlichkeiten (src/engine/license.ts): Was der eigene Verein nicht bezahlen
  kann (book), wird zur Verbindlichkeit (state.debt); nach jedem Spieltag tilgt der
  Kontostand sie (Buchung „Schuldentilgung“). In der 1.–3. Liga: Verbindlichkeiten über
  20 % der Gehälter = Insolvenz (einmal je Saison): 9 Punkte Abzug, Gläubiger verzichten auf
  60 %, Vorstand −20. Lizenzprüfung zum Saisonende, wenn der Verein (nach Auf-/Abstieg) in
  der 1.–3. Liga spielt: Liquidität = Kontostand − Verbindlichkeiten, Reserve 15 % der
  Gehälter. Erteilt: Liquidität ≥ Reserve, keine Schulden, Gehälter ≤ 110 % des Gehaltsrahmens.
  Verweigert: Liquidität < −15 % der Gehälter – eine Klasse tiefer als sportlich erreicht
  (Aufsteiger bleibt, aus der 3. Liga in die eigene Regionalliga, sonst Karriereende wie beim
  Abstieg in eine fremde Regionalliga). Sonst Auflagen: Bis zur Winterpause Liquidität ≥
  Reserve, sonst 3 Punkte Abzug. Punktabzüge stehen in league.deductions (nur laufende
  Saison, Tabelle mit Sternchen). Ein Jobwechsel lässt Schulden und Lizenz beim alten Verein.
- Sieg 3 Punkte, Unentschieden 1, Niederlage 0
- Tabelle: Punkte > Tordifferenz > geschossene Tore
- Kader: 18–30 Spieler, Positionen TW, IV, AV, ZM, OM, FL, ST
- Gesichter (src/engine/face.ts, Zeichnung in src/components/Face.tsx): jeder Spieler
  hat ein erfundenes, gezeichnetes Gesicht aus ID und Name (nichts davon im Speicherstand).
  Hautton, Kopfform, Augen, Nase, Mund, Frisur und Haarfarbe bleiben ein Leben lang gleich;
  mit dem Alter kommen Bart (unter 18 keiner, mit 18 höchstens Stoppeln), graue Haare
  (ab 30–42), Geheimratsecken und Falten (ab 30). Trikot in den Vereinsfarben.
  Neue Merkmale in faceOf nur hinten anhängen, sonst ändern sich alle Gesichter.
  Hautton nach Herkunft (origin, sonst nation; SKIN_PROFILES, alle Töne bleiben möglich),
  bei Ostasien/Afrika/Maghreb dunkles Haar und dunkle Augen; ohne nation (alte Spielstände)
  die alten Gewichte. Vereinslegenden speichern nation/origin für das Gesicht.
- Spielereigenschaften (src/engine/traits.ts): 0–2 je Spieler (etwa 55 % haben mindestens
  eine), fest aus ID und Position, nichts davon im Speicherstand; neue Eigenschaften nur
  hinten anhängen. Kopfballstark, Schnell, Techniker, Torjäger, Spielmacher, Zweikampfstark,
  Führungsspieler, Standardspezialist, Ausdauernd, Robust, Trainingsfleißig, Glanzparaden und
  Elfmeterkiller (nur Torhüter), Schwächen Verletzungsanfällig und Heißsporn. Wirkung in der
  Match-Engine (Mannschaftsteile bis +6 % je Spieler, Schützen- und Vorlagengewicht,
  Abschluss, Karten ×2, Verletzungen ×2,2 bzw. ×0,45, Kraftverlust ×0,8, Führung +1 % für
  höchstens zwei, Freistoß +10, Elfmeter −8 Prozentpunkte gegen Elfmeterkiller), beim
  Training (Fleißig ×1,5 Entwicklung) und im Ticker (eigene Sätze ohne Zufall).
- Spielerwerte: Stärke 1–100, Alter 17–36 (Jugend ab 13), Form 1–10, Potenzial,
  Marktwert in Euro, Vertragslaufzeit in Saisons
- Formationen: 4-4-2, 4-3-3, 3-5-2, 4-2-3-1, 5-3-2, dazu eigene (src/engine/formations.ts,
  Editor src/components/FormationEditor.tsx, Taktik → „+ Eigene Formation“). Die zehn Feldspieler
  werden frei verschoben (Ziehen oder Pfeiltasten, Feld x 6–94, y 12–84, Torwart fest); der Code
  "eigen:x-y.x-y…" trägt die Positionen selbst, die Engine braucht keinen weiteren Zustand.
  Rolle aus der Lage (slotRole, passt zu allen Standardformationen): außen (x < 22 oder > 78) ab
  Höhe 62 AV, darüber ab 50 AV, sonst FL; innen ab 62 IV, ab 50 ZM, ab 30 OM, davor ST. Gültig mit
  3–5 Abwehrspielern, mindestens einem ZM/OM und einem ST/FL, keine zwei Spieler enger als 7
  (Feld 68 × 100). Höhe wirkt: je Prozentpunkt höher als das 4-4-2 im Mittel (53,6) +0,5 % Angriff
  und −0,5 % Abwehr, höchstens ±5 %; Fünferkette zählt für das Flügelspiel des Gegners. Bis zu sechs
  gespeichert (GameState.formations, Name bis 24 Zeichen, gleicher Name oder gleiche Aufstellung
  ersetzt), wählbar in Taktik und Live-Spiel. Die KI spielt nur Standardformationen.
- Spielstil: defensiv / ausgewogen / offensiv; Pressing: niedrig / mittel / hoch
- Spielanweisung (src/engine/instructions.ts): Keine Vorgabe, Konter, Flügelspiel,
  Lange Bälle, Ballbesitz. Wirkung hängt vom Gegner ab (Konter gegen offensive
  Gegner und hohes Pressing, Flügelspiel braucht Viererkette und Flügel und leidet
  gegen die Fünferkette, Lange Bälle gegen hohes Pressing, Ballbesitz anfällig
  gegen hohes Pressing). Über alle Gegner etwa gleich stark wie keine Vorgabe.
  Die KI wählt passend zum Spielstil; der Spielstil des nächsten Gegners wird angezeigt.
- Rollen: Kapitän (+1 bis +2 % Stärke nach Alter, solange er spielt),
  Elfmeterschütze (auch Erster im Elfmeterschießen), Freistoßschütze; ohne
  Vorgabe der Beste der Startelf. Im Spiel: etwa 0,3 Elfmeter (rund 78 % Treffer)
  und gut 1 direkter Freistoß (rund 8 %) je Partie; Training Taktik verbessert Standards.
- Siegchance (src/engine/odds.ts, Anzeige src/components/Odds.tsx): Monte-Carlo mit der echten
  Match-Engine. Vor dem Anpfiff 400 Durchläufe der Partie, wie sie angepfiffen würde
  (nextMatchOddsInput: Liga über createMatchState, Pokal/Europapokal über createCupMatch), mit
  neu gewürfelter Tagesform; Wechsel macht in allen Durchläufen der Co-Trainer. Live 300
  Durchläufe ab dem aktuellen MatchState, neu alle 5 Minuten und bei Tor, Platzverweis, Wechsel,
  Taktik, Verlängerung und jedem Elfmeter. Seeds je Durchlauf aus hashSeed(`odds:<Partie>` + Nummer),
  nie der echte Spiel-Seed: gleiche Lage → gleiche Prognose, Taktikänderungen zeigen ihre Wirkung
  ohne Rauschen. K.-o.: Weiterkommen, Sieg in 90 Min. / Verlängerung / Niederlage. Die Oberfläche
  rechnet in Häppchen von 12 ms (setTimeout), Ergebnisse je Spielstand in einer WeakMap. Anzeige
  auf der Übersicht (nächstes Spiel), in der Taktik (mit Veränderung gegenüber vorher) und im
  Live-Spiel; percents() rundet auf zusammen genau 100.
