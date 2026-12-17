// Echte Ligen und Vereine (Stand Saison 2025/26, ohne Gewähr) für den bayerischen
// Weg von der A-Klasse bis zur Bundesliga. Wappen werden selbst gezeichnet,
// Spieler sind erfunden. Ab der Landesliga abwärts entstehen Vereine aus echten
// Orten des gewählten Bezirks; die Ligazusammensetzung dort ist nicht die echte.

export interface ClubSeed {
  name: string
  short: string
  abbr: string
  colors: [string, string]
  /** Stärke der ersten Elf (1–100) */
  rating: number
  stadium?: string
  capacity?: number
  /** Verein aus Bayern */
  bavarian: boolean
  /** Zweite Mannschaft (darf nicht über die 3. Liga hinaus) */
  reserve: boolean
  /** Bayerische Vereine: Nord- oder Südhälfte (bestimmt die Bayernliga beim Abstieg) */
  half?: 'Nord' | 'Süd'
}

/** Bayerische Vereine (Kurzname) aus der Nordhälfte – alle anderen gehören zum Süden */
const NORD = new Set([
  'Nürnberg', 'Fürth', 'Regensburg', 'Schweinfurt', 'Würzburg', 'Bayreuth', 'Aschaffenburg', 'Vilzing',
  'Nürnberg II', 'Aubstadt', 'Ansbach', 'Fürth II', 'Eichstätt',
])

// [Name, Kurzname, Kürzel, Farbe 1, Farbe 2, Stärke, Stadion, Plätze, Merkmale ('by' = Bayern, 'ii' = zweite Mannschaft)]
type Row = [string, string, string, string, string, number, string?, number?, string?]

function rows(list: Row[]): ClubSeed[] {
  return list.map(([name, short, abbr, c1, c2, rating, stadium, capacity, flags = '']) => ({
    name,
    short,
    abbr,
    colors: [c1, c2],
    rating,
    stadium: stadium || undefined,
    capacity: capacity || undefined,
    bavarian: flags.includes('by'),
    reserve: flags.includes('ii'),
    half: flags.includes('by') ? (NORD.has(short) ? 'Nord' : 'Süd') : undefined,
  }))
}

function half(h: 'Nord' | 'Süd', list: Row[]): ClubSeed[] {
  return rows(list).map((c) => ({ ...c, half: h }))
}

export const BUNDESLIGA = rows([
  ['FC Bayern München', 'Bayern', 'FCB', '#dc052d', '#ffffff', 86, 'Allianz Arena', 75024, 'by'],
  ['Borussia Dortmund', 'Dortmund', 'BVB', '#fde100', '#000000', 82, 'Signal Iduna Park', 81365],
  ['Bayer 04 Leverkusen', 'Leverkusen', 'B04', '#e32221', '#000000', 81, 'BayArena', 30210],
  ['RB Leipzig', 'Leipzig', 'RBL', '#ffffff', '#dd0741', 80, 'Red Bull Arena', 47069],
  ['Eintracht Frankfurt', 'Frankfurt', 'SGE', '#e1000f', '#000000', 79, 'Deutsche Bank Park', 58000],
  ['VfB Stuttgart', 'Stuttgart', 'VFB', '#ffffff', '#e32219', 79, 'MHPArena', 60058],
  ['SC Freiburg', 'Freiburg', 'SCF', '#e2001a', '#ffffff', 77, 'Europa-Park Stadion', 34700],
  ['TSG Hoffenheim', 'Hoffenheim', 'TSG', '#1961b5', '#ffffff', 76, 'PreZero Arena', 30150],
  ['1. FSV Mainz 05', 'Mainz', 'M05', '#c3141e', '#ffffff', 75, 'MEWA Arena', 33305],
  ['VfL Wolfsburg', 'Wolfsburg', 'WOB', '#65b32e', '#ffffff', 75, 'Volkswagen Arena', 30000],
  ['Borussia Mönchengladbach', 'Gladbach', 'BMG', '#ffffff', '#1b1b1b', 74, 'Borussia-Park', 54042],
  ['SV Werder Bremen', 'Bremen', 'SVW', '#1d9053', '#ffffff', 74, 'Weserstadion', 42100],
  ['1. FC Union Berlin', 'Union', 'FCU', '#eb1923', '#ffffff', 73, 'Stadion An der Alten Försterei', 22012],
  ['FC Augsburg', 'Augsburg', 'FCA', '#ba3733', '#ffffff', 72, 'WWK Arena', 30660, 'by'],
  ['1. FC Köln', 'Köln', 'KOE', '#ed1c24', '#ffffff', 72, 'RheinEnergieStadion', 50000],
  ['Hamburger SV', 'Hamburg', 'HSV', '#ffffff', '#0a3f86', 72, 'Volksparkstadion', 57000],
  ['FC St. Pauli', 'St. Pauli', 'STP', '#624839', '#ffffff', 71, 'Millerntor-Stadion', 29546],
  ['1. FC Heidenheim 1846', 'Heidenheim', 'FCH', '#e2001a', '#003b79', 70, 'Voith-Arena', 15000],
])

export const ZWEITE_BUNDESLIGA = rows([
  ['FC Schalke 04', 'Schalke', 'S04', '#004d9d', '#ffffff', 69, 'Veltins-Arena', 62271],
  ['Hertha BSC', 'Hertha', 'BSC', '#005ca9', '#ffffff', 69, 'Olympiastadion Berlin', 74475],
  ['VfL Bochum', 'Bochum', 'BOC', '#005ca9', '#ffffff', 68, 'Vonovia Ruhrstadion', 26000],
  ['Holstein Kiel', 'Kiel', 'KSV', '#003b8e', '#ffffff', 68, 'Holstein-Stadion', 15034],
  ['Hannover 96', 'Hannover', 'H96', '#c8102e', '#000000', 68, 'Heinz von Heiden Arena', 49000],
  ['1. FC Kaiserslautern', 'Kaiserslautern', 'FCK', '#e00017', '#ffffff', 68, 'Fritz-Walter-Stadion', 49327],
  ['Fortuna Düsseldorf', 'Düsseldorf', 'F95', '#e3001b', '#ffffff', 68, 'Merkur Spiel-Arena', 54600],
  ['SV Darmstadt 98', 'Darmstadt', 'D98', '#004e9e', '#ffffff', 67, 'Merck-Stadion am Böllenfalltor', 17810],
  ['1. FC Nürnberg', 'Nürnberg', 'FCN', '#aa1e2e', '#000000', 67, 'Max-Morlock-Stadion', 50000, 'by'],
  ['SC Paderborn 07', 'Paderborn', 'SCP', '#003a7d', '#000000', 67, 'Home Deluxe Arena', 15000],
  ['1. FC Magdeburg', 'Magdeburg', 'FCM', '#005ca9', '#ffffff', 67, 'Avnet Arena', 30098],
  ['Karlsruher SC', 'Karlsruhe', 'KSC', '#004c99', '#ffffff', 66, 'BBBank Wildpark', 34302],
  ['SV Elversberg', 'Elversberg', 'SVE', '#000000', '#ffffff', 66, 'Ursapharm-Arena an der Kaiserlinde', 10000],
  ['Arminia Bielefeld', 'Bielefeld', 'DSC', '#005ca9', '#000000', 66, 'SchücoArena', 26515],
  ['Dynamo Dresden', 'Dresden', 'SGD', '#fcdc00', '#000000', 66, 'Rudolf-Harbig-Stadion', 32066],
  ['SpVgg Greuther Fürth', 'Fürth', 'SGF', '#00843d', '#ffffff', 65, 'Sportpark Ronhof Thomas Sommer', 16626, 'by'],
  ['Preußen Münster', 'Münster', 'PRM', '#008a46', '#ffffff', 64, 'LVM-Preußenstadion', 14300],
  ['Eintracht Braunschweig', 'Braunschweig', 'EBS', '#ffd400', '#003f87', 64, 'Eintracht-Stadion', 23325],
])

export const DRITTE_LIGA = rows([
  ['SSV Jahn Regensburg', 'Regensburg', 'SSV', '#d71920', '#ffffff', 62, 'Jahnstadion Regensburg', 15210, 'by'],
  ['SSV Ulm 1846', 'Ulm', 'ULM', '#000000', '#ffffff', 62, 'Donaustadion', 17400],
  ['1. FC Saarbrücken', 'Saarbrücken', 'FCS', '#00539f', '#000000', 62, 'Ludwigsparkstadion', 16003],
  ['TSV 1860 München', '1860', 'M60', '#2a7ab8', '#ffffff', 61, 'Grünwalder Stadion', 15000, 'by'],
  ['FC Energie Cottbus', 'Cottbus', 'FCE', '#e30613', '#ffffff', 61, 'LEAG Energie Stadion', 22528],
  ['F.C. Hansa Rostock', 'Rostock', 'HRO', '#00509d', '#ffffff', 61, 'Ostseestadion', 29000],
  ['MSV Duisburg', 'Duisburg', 'MSV', '#005ca9', '#ffffff', 60, 'Schauinsland-Reisen-Arena', 31500],
  ['Alemannia Aachen', 'Aachen', 'AAC', '#ffd600', '#000000', 60, 'Tivoli', 32960],
  ['Rot-Weiss Essen', 'Essen', 'RWE', '#e2001a', '#ffffff', 60, 'Stadion an der Hafenstraße', 19962],
  ['VfL Osnabrück', 'Osnabrück', 'OSN', '#6d2c91', '#ffffff', 60, 'Bremer Brücke', 15741],
  ['SV Wehen Wiesbaden', 'Wiesbaden', 'SWW', '#e2001a', '#000000', 60, 'BRITA-Arena', 15295],
  ['FC Ingolstadt 04', 'Ingolstadt', 'FCI', '#e30613', '#1a1a1a', 60, 'Audi Sportpark', 15200, 'by'],
  ['SC Verl', 'Verl', 'VER', '#000000', '#ffffff', 59, 'Sportclub Arena', 5207],
  ['SV Waldhof Mannheim', 'Mannheim', 'WMA', '#003c8f', '#000000', 59, 'Carl-Benz-Stadion', 24302],
  ['FC Erzgebirge Aue', 'Aue', 'AUE', '#6a1f80', '#ffffff', 58, 'Erzgebirgsstadion', 15500],
  ['FC Viktoria Köln', 'Viktoria Köln', 'VIK', '#e30613', '#ffffff', 58, 'Sportpark Höhenberg', 8343],
  ['VfB Stuttgart II', 'Stuttgart II', 'VF2', '#ffffff', '#e32219', 57, 'GAZi-Stadion auf der Waldau', 11410, 'ii'],
  ['TSG Hoffenheim II', 'Hoffenheim II', 'TS2', '#1961b5', '#ffffff', 57, 'Dietmar-Hopp-Stadion', 6350, 'ii'],
  ['1. FC Schweinfurt 05', 'Schweinfurt', 'S05', '#00843d', '#ffffff', 56, 'Sachs-Stadion', 15060, 'by'],
  ['TSV Havelse', 'Havelse', 'HAV', '#004b93', '#ffffff', 56, '', 0],
])

export const REGIONALLIGA_BAYERN = rows([
  ['SpVgg Unterhaching', 'Unterhaching', 'UHA', '#e2001a', '#003b79', 56, 'uhlsport PARK', 15053, 'by'],
  ['Würzburger Kickers', 'Würzburg', 'FWK', '#e2001a', '#ffffff', 55, 'Dallenbergstadion', 13090, 'by'],
  ['FC Bayern München II', 'Bayern II', 'FB2', '#dc052d', '#ffffff', 55, 'Grünwalder Stadion', 15000, 'by,ii'],
  ['SV Wacker Burghausen', 'Burghausen', 'WAC', '#1d1d1b', '#ffffff', 53, 'Wacker-Arena', 10000, 'by'],
  ['SpVgg Bayreuth', 'Bayreuth', 'SBT', '#fdd800', '#000000', 52, 'Hans-Walter-Wild-Stadion', 21500, 'by'],
  ['FV Illertissen', 'Illertissen', 'FVI', '#1d1d1b', '#ffffff', 53, '', 0, 'by'],
  ['Viktoria Aschaffenburg', 'Aschaffenburg', 'VIA', '#004b93', '#ffffff', 53, 'Stadion am Schönbusch', 15000, 'by'],
  ['DJK Vilzing', 'Vilzing', 'VIL', '#00843d', '#ffffff', 52, '', 0, 'by'],
  ['1. FC Nürnberg II', 'Nürnberg II', 'FN2', '#aa1e2e', '#000000', 52, '', 0, 'by,ii'],
  ['TSV Aubstadt', 'Aubstadt', 'AUB', '#e2001a', '#ffffff', 51, '', 0, 'by'],
  ['SpVgg Ansbach 09', 'Ansbach', 'ANS', '#e2001a', '#ffffff', 51, '', 0, 'by'],
  ['SpVgg Greuther Fürth II', 'Fürth II', 'GF2', '#00843d', '#ffffff', 51, '', 0, 'by,ii'],
  ['FC Augsburg II', 'Augsburg II', 'FA2', '#ba3733', '#ffffff', 51, '', 0, 'by,ii'],
  ['TSV Buchbach', 'Buchbach', 'BUB', '#00843d', '#ffffff', 50, '', 0, 'by'],
  ['VfB Eichstätt', 'Eichstätt', 'EIC', '#e2001a', '#ffffff', 50, '', 0, 'by'],
  ['SpVgg Hankofen-Hailing', 'Hankofen', 'HAN', '#004b93', '#ffffff', 50, '', 0, 'by'],
  ['TSV Schwaben Augsburg', 'Schwaben Augsburg', 'TSA', '#6a1f80', '#ffffff', 50, '', 0, 'by'],
  ['Türkgücü München', 'Türkgücü', 'TGM', '#e2001a', '#ffffff', 50, '', 0, 'by'],
])

export const BAYERNLIGA_SUED = half('Süd', [
  ['TSV Kottern', 'Kottern', 'KOT', '#e2001a', '#ffffff', 49, '', 0, 'by'],
  ['FC Memmingen', 'Memmingen', 'MEM', '#e2001a', '#ffffff', 49, '', 0, 'by'],
  ['TSV 1860 Rosenheim', 'Rosenheim', 'ROS', '#00843d', '#ffffff', 48, '', 0, 'by'],
  ['SV Kirchanger', 'Kirchanger', 'KIR', '#004b93', '#ffffff', 48, '', 0, 'by'],
  ['TSV Landsberg', 'Landsberg', 'LAN', '#e2001a', '#ffffff', 48, '', 0, 'by'],
  ['SV Heimstetten', 'Heimstetten', 'HEI', '#e2001a', '#000000', 47, '', 0, 'by'],
  ['1. FC Sonthofen', 'Sonthofen', 'SON', '#004b93', '#ffffff', 47, '', 0, 'by'],
  ['FC Pipinsried', 'Pipinsried', 'PIP', '#000000', '#ffffff', 46, '', 0, 'by'],
  ['TSV Schwabmünchen', 'Schwabmünchen', 'SMÜ', '#004b93', '#ffffff', 46, '', 0, 'by'],
  ['TuS Holzkirchen', 'Holzkirchen', 'HOL', '#00843d', '#ffffff', 46, '', 0, 'by'],
  ['TSV 1865 Dachau', 'Dachau', 'DAC', '#e2001a', '#ffffff', 45, '', 0, 'by'],
  ['SpVgg Landshut', 'Landshut', 'LSH', '#004b93', '#ffffff', 45, '', 0, 'by'],
  ['FC Ismaning', 'Ismaning', 'ISM', '#e2001a', '#ffffff', 45, '', 0, 'by'],
  ['FC Deisenhofen', 'Deisenhofen', 'DEI', '#004b93', '#ffd400', 44, '', 0, 'by'],
  ['SV Erlbach', 'Erlbach', 'ERL', '#00843d', '#ffffff', 44, '', 0, 'by'],
  ['SV Pullach', 'Pullach', 'PUL', '#e2001a', '#ffffff', 44, '', 0, 'by'],
  ['FC Gundelfingen', 'Gundelfingen', 'GUN', '#004b93', '#ffffff', 43, '', 0, 'by'],
  ['TSV Nördlingen', 'Nördlingen', 'NÖR', '#e2001a', '#ffffff', 43, '', 0, 'by'],
])

export const BAYERNLIGA_NORD = half('Nord', [
  ['DJK Gebenbach', 'Gebenbach', 'GEB', '#00843d', '#ffffff', 49, '', 0, 'by'],
  ['TSV Kornburg', 'Kornburg', 'KOR', '#e2001a', '#ffffff', 48, '', 0, 'by'],
  ['ASV Cham', 'Cham', 'CHA', '#e2001a', '#ffffff', 48, '', 0, 'by'],
  ['SC Eltersdorf', 'Eltersdorf', 'ELT', '#004b93', '#ffffff', 48, '', 0, 'by'],
  ['ATSV Erlangen', 'Erlangen', 'ERG', '#e2001a', '#ffffff', 47, '', 0, 'by'],
  ['SV Donaustauf', 'Donaustauf', 'DON', '#004b93', '#ffffff', 47, '', 0, 'by'],
  ['TSV Großbardorf', 'Großbardorf', 'GRO', '#e2001a', '#ffffff', 47, '', 0, 'by'],
  ['1. FC Geesdorf', 'Geesdorf', 'GEE', '#004b93', '#ffffff', 46, '', 0, 'by'],
  ['SpVgg Jahn Forchheim', 'Forchheim', 'FOR', '#e2001a', '#ffffff', 46, '', 0, 'by'],
  ['Würzburger FV', 'Würzburger FV', 'WFV', '#e2001a', '#000000', 46, '', 0, 'by'],
  ['ASV Neumarkt', 'Neumarkt', 'NEU', '#e2001a', '#ffffff', 45, '', 0, 'by'],
  ['DJK Ammerthal', 'Ammerthal', 'AMM', '#00843d', '#ffffff', 45, '', 0, 'by'],
  ['SV Seligenporten', 'Seligenporten', 'SEL', '#e2001a', '#ffffff', 45, '', 0, 'by'],
  ['FC Coburg', 'Coburg', 'COB', '#004b93', '#ffffff', 44, '', 0, 'by'],
  ['TSV Neudrossenfeld', 'Neudrossenfeld', 'NDR', '#e2001a', '#ffffff', 44, '', 0, 'by'],
  ['TSV Abtswind', 'Abtswind', 'ABT', '#004b93', '#ffffff', 44, '', 0, 'by'],
  ['SpVgg Bayern Hof', 'Hof', 'HOF', '#e2001a', '#ffffff', 43, '', 0, 'by'],
  ['TSV Karlburg', 'Karlburg', 'KAR', '#00843d', '#ffffff', 43, '', 0, 'by'],
])

/** Vereine aus anderen Regionalligen: steigen in die 3. Liga auf, Absteiger landen hier */
export const REGIONALLIGA_ANDERE = rows([
  ['Kickers Offenbach', 'Offenbach', 'OFC', '#e2001a', '#ffffff', 55, 'Bieberer Berg', 20500],
  ['1. FC Lokomotive Leipzig', 'Lok Leipzig', 'LOK', '#004b93', '#ffd400', 55, 'Bruno-Plache-Stadion', 10900],
  ['FC Carl Zeiss Jena', 'Jena', 'FCC', '#004b93', '#ffd400', 55, 'Ernst-Abbe-Sportfeld', 15000],
  ['Chemnitzer FC', 'Chemnitz', 'CFC', '#6cace4', '#ffffff', 54, 'Stadion an der Gellertstraße', 15000],
  ['Rot-Weiß Oberhausen', 'Oberhausen', 'RWO', '#e2001a', '#ffffff', 54, 'Stadion Niederrhein', 21318],
  ['Wuppertaler SV', 'Wuppertal', 'WSV', '#e2001a', '#004b93', 53, 'Stadion am Zoo', 23067],
  ['SV Meppen', 'Meppen', 'SVM', '#004b93', '#ffffff', 54, 'Hänsch-Arena', 13815],
  ['VfB Lübeck', 'Lübeck', 'VFL', '#00843d', '#ffffff', 53, 'Stadion an der Lohmühle', 17849],
  ['Stuttgarter Kickers', 'Kickers', 'SKI', '#004b93', '#ffffff', 54, 'GAZi-Stadion auf der Waldau', 11410],
  ['FC 08 Homburg', 'Homburg', 'HOM', '#00843d', '#ffffff', 53, 'Waldstadion Homburg', 16488],
  ['BFC Dynamo', 'BFC', 'BFC', '#8b1a2b', '#ffffff', 53, 'Sportforum Hohenschönhausen', 10000],
  ['Hallescher FC', 'Halle', 'HFC', '#e2001a', '#ffffff', 54, 'Leuna-Chemie-Stadion', 15057],
  ['SV Sandhausen', 'Sandhausen', 'SVS', '#000000', '#ffffff', 55, 'BWT-Stadion am Hardtwald', 15414],
  ['Borussia Dortmund II', 'Dortmund II', 'BV2', '#fde100', '#000000', 54, 'Stadion Rote Erde', 9999, 'ii'],
  ['Hannover 96 II', 'Hannover II', 'H92', '#c8102e', '#000000', 53, '', 0, 'ii'],
  ['SC Fortuna Köln', 'Fortuna Köln', 'FKÖ', '#e2001a', '#ffffff', 53, 'Südstadion', 11748],
  ['KSV Hessen Kassel', 'Kassel', 'KSV', '#e2001a', '#ffffff', 53, 'Auestadion', 18737],
])

export type BezirkId = 'oberbayern' | 'niederbayern' | 'schwaben' | 'oberpfalz' | 'oberfranken' | 'mittelfranken' | 'unterfranken'

export interface Bezirk {
  id: BezirkId
  name: string
  bayernliga: 'Nord' | 'Süd'
  landesliga: string
  kreis: string
  places: string[]
}

export const BEZIRKE: Bezirk[] = [
  {
    id: 'oberbayern',
    name: 'Oberbayern',
    bayernliga: 'Süd',
    landesliga: 'Südost',
    kreis: 'Zugspitze',
    places: 'Peißenberg Peiting Murnau Penzberg Weilheim Schongau Garmisch-Partenkirchen Bad Tölz Wolfratshausen Geretsried Miesbach Hausham Tegernsee Bad Aibling Kolbermoor Prien Traunstein Traunreut Trostberg Altötting Neuötting Mühldorf Waldkraiburg Wasserburg Ebersberg Grafing Poing Vaterstetten Erding Freising Moosburg Neufahrn Eching Unterschleißheim Garching Ottobrunn Haar Gräfelfing Planegg Germering Fürstenfeldbruck Olching Puchheim Gröbenzell Starnberg Gauting Herrsching Pfaffenhofen Schrobenhausen Neuburg Manching Gaimersheim Kösching Bad Reichenhall Freilassing Laufen Berchtesgaden Töging Schliersee Oberammergau Seefeld Tutzing Dießen Utting Kaufering Hohenpeißenberg Uffing Ohlstadt Farchant Mittenwald'.split(' '),
  },
  {
    id: 'niederbayern',
    name: 'Niederbayern',
    bayernliga: 'Süd',
    landesliga: 'Mitte',
    kreis: 'Straubing',
    places: 'Straubing Deggendorf Plattling Landau Dingolfing Vilsbiburg Passau Vilshofen Pocking Bad Griesbach Pfarrkirchen Eggenfelden Simbach Rotthalmünster Tittling Freyung Grafenau Regen Zwiesel Viechtach Bogen Osterhofen Hengersberg Schöllnach Waldkirchen Hauzenberg Ruhstorf Fürstenzell Ortenburg Aidenbach Arnstorf Mainburg Rottenburg Kelheim Abensberg Neustadt Saal Ergolding Essenbach Altdorf Geisenhausen Velden Frontenhausen Mallersdorf Geiselhöring Wallersdorf Künzing Aholming Niederwinkling Mitterfels Kirchroth Hunderdorf Steinach Parkstetten Atting Aiterhofen Leiblfing Straßkirchen Oberschneiding Natternberg Metten Lalling Rinchnach Spiegelau Bischofsmais'.split(' '),
  },
  {
    id: 'schwaben',
    name: 'Schwaben',
    bayernliga: 'Süd',
    landesliga: 'Südwest',
    kreis: 'Allgäu',
    places: 'Kempten Kaufbeuren Füssen Marktoberdorf Obergünzburg Immenstadt Oberstdorf Lindau Lindenberg Weiler Mindelheim Bad Wörishofen Türkheim Buchloe Krumbach Thannhausen Ichenhausen Günzburg Leipheim Burgau Dillingen Lauingen Wertingen Donauwörth Rain Harburg Oettingen Wemding Neusäß Gersthofen Stadtbergen Königsbrunn Bobingen Friedberg Mering Aichach Dasing Babenhausen Senden Weißenhorn Vöhringen Neu-Ulm Bellenberg Altenstadt Ottobeuren Bad Grönenbach Legau Kammlach Pfronten Nesselwang Kaltental Waal Biessenhofen Bidingen Ronsberg Dietmannsried Durach Sulzberg Wiggensbach Altusried Lauben Kimratshofen'.split(' '),
  },
  {
    id: 'oberpfalz',
    name: 'Oberpfalz',
    bayernliga: 'Nord',
    landesliga: 'Mitte',
    kreis: 'Amberg/Weiden',
    places: 'Weiden Amberg Sulzbach-Rosenberg Schwandorf Burglengenfeld Maxhütte-Haidhof Teublitz Nabburg Pfreimd Oberviechtach Neunburg Roding Bad Kötzting Furth im Wald Waldmünchen Regenstauf Lappersdorf Neutraubling Obertraubling Hemau Parsberg Velburg Berching Freystadt Postbauer-Heng Mühlhausen Vohenstrauß Pleystein Eschenbach Grafenwöhr Pressath Kemnath Erbendorf Tirschenreuth Mitterteich Waldsassen Waldershof Kastl Hirschau Schnaittenbach Vilseck Auerbach Neukirchen Kallmünz Beratzhausen Bodenwöhr Bruck Wackersdorf Schwarzenfeld Freudenberg Kümmersbruck Rieden Ensdorf Hahnbach Edelsfeld Königstein Weiherhammer Etzenricht Luhe Wernberg'.split(' '),
  },
  {
    id: 'oberfranken',
    name: 'Oberfranken',
    bayernliga: 'Nord',
    landesliga: 'Nordost',
    kreis: 'Bamberg',
    places: 'Bamberg Kulmbach Kronach Lichtenfels Selb Marktredwitz Wunsiedel Rehau Naila Münchberg Helmbrechts Schwarzenbach Stadtsteinach Ludwigsstadt Pressig Mitwitz Neustadt Rödental Sonnefeld Weismain Burgkunstadt Altenkunstadt Ebensfeld Bad Staffelstein Scheßlitz Hallstadt Baunach Ebern Pretzfeld Ebermannstadt Gößweinstein Pegnitz Creußen Bindlach Weidenberg Gefrees Bad Berneck Thurnau Mainleus Hirschaid Buttenheim Eggolsheim Kirchehrenbach Memmelsdorf Strullendorf Breitengüßbach Zapfendorf Rattelsdorf Gundelsheim Stegaurach Litzendorf Viereth Pettstadt Frensdorf Burgebrach Schlüsselfeld Burgwindheim Ebrach Steinwiesen Küps'.split(' '),
  },
  {
    id: 'mittelfranken',
    name: 'Mittelfranken',
    bayernliga: 'Nord',
    landesliga: 'Nordost',
    kreis: 'Erlangen/Pegnitzgrund',
    places: 'Schwabach Roth Hilpoltstein Wendelstein Feucht Altdorf Lauf Röthenbach Hersbruck Schnaittach Herzogenaurach Höchstadt Neustadt an der Aisch Bad Windsheim Uffenheim Rothenburg Feuchtwangen Dinkelsbühl Wassertrüdingen Gunzenhausen Weißenburg Treuchtlingen Pleinfeld Spalt Georgensgmünd Heilsbronn Neuendettelsau Windsbach Lichtenau Herrieden Leutershausen Dietenhofen Cadolzburg Langenzenn Zirndorf Oberasbach Stein Großhabersdorf Baiersdorf Eckental Heroldsberg Kalchreuth Uttenreuth Weisendorf Emskirchen Markt Erlbach Scheinfeld Burgthann Schwarzenbruck Rednitzhembach Büchenbach Abenberg Allersberg Thalmässing Greding Ellingen Absberg Kammerstein Rohr Igensdorf Gräfenberg'.split(' '),
  },
  {
    id: 'unterfranken',
    name: 'Unterfranken',
    bayernliga: 'Nord',
    landesliga: 'Nordwest',
    kreis: 'Würzburg',
    places: 'Kitzingen Dettelbach Volkach Gerolzhofen Haßfurt Zeil Eltmann Hofheim Bad Königshofen Bad Neustadt Mellrichstadt Bad Kissingen Hammelburg Bad Brückenau Gemünden Lohr Marktheidenfeld Karlstadt Arnstein Ochsenfurt Marktbreit Giebelstadt Randersacker Höchberg Veitshöchheim Zellingen Estenfeld Rottendorf Kürnach Goldbach Hösbach Alzenau Kahl Großostheim Stockstadt Obernburg Erlenbach Klingenberg Miltenberg Amorbach Elsenfeld Sulzbach Bürgstadt Kleinwallstadt Mömbris Schöllkrippen Haibach Gochsheim Schwebheim Sennfeld Grafenrheinfeld Werneck Poppenhausen Eibelstadt Kist Reichenberg Eisingen Waldbüttelbrunn Margetshöchheim Thüngersheim Retzbach Eußenheim'.split(' '),
  },
]

/** Vereinsformen für erzeugte Amateurvereine (mit Gewicht) */
export const CLUB_FORMS: [string, number][] = [
  ['TSV', 6], ['SV', 6], ['FC', 5], ['SpVgg', 3], ['DJK', 3], ['TuS', 2], ['SC', 2], ['ASV', 2],
  ['SG', 2], ['FSV', 1], ['1. FC', 1], ['TSG', 1], ['BSC', 1], ['VfB', 1], ['VfL', 1], ['TV', 1],
]

/** Vereinsfarben für Amateurvereine */
export const AMATEUR_COLORS: [string, string][] = [
  ['#e2001a', '#ffffff'], ['#004b93', '#ffffff'], ['#00843d', '#ffffff'], ['#000000', '#ffffff'],
  ['#ffd400', '#000000'], ['#e2001a', '#000000'], ['#004b93', '#ffd400'], ['#6a1f80', '#ffffff'],
  ['#ffffff', '#e2001a'], ['#ffffff', '#004b93'], ['#ffffff', '#00843d'], ['#8b1a2b', '#ffffff'],
  ['#f39200', '#000000'], ['#6cace4', '#ffffff'],
]
