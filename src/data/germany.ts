// Echte Ligen und Vereine (Stand Saison 2025/26, ohne Gewähr) von der Oberliga
// bis zur Bundesliga in allen Landesverbänden. Wappen werden selbst gezeichnet,
// Spieler sind erfunden. Unterhalb der Oberliga entstehen Vereine aus echten
// Orten der gewählten Region (src/data/regions.ts); die Ligazusammensetzung
// dort ist nicht die echte.
import { REGIONALLIGA_NAMES, VERBAND_OBERLIGA, type RegionalligaId } from './verbaende'

export interface ClubSeed {
  name: string
  short: string
  abbr: string
  colors: [string, string]
  /** Stärke der ersten Elf (1–100) */
  rating: number
  stadium?: string
  capacity?: number
  /** Landesverband (Kürzel aus src/data/verbaende.ts) */
  verband: string
  /** Oberliga, in der der Verein unterhalb der Regionalliga spielt */
  oberliga: string
  /** Zweite Mannschaft (darf nicht über die 3. Liga hinaus) */
  reserve: boolean
}

/** Bayerische Vereine (Kurzname) aus der Nordhälfte – alle anderen gehören zum Süden */
const NORD = new Set([
  'Nürnberg', 'Fürth', 'Regensburg', 'Schweinfurt', 'Würzburg', 'Bayreuth', 'Aschaffenburg', 'Vilzing',
  'Nürnberg II', 'Aubstadt', 'Ansbach', 'Fürth II', 'Eichstätt',
])

/** Oberliga eines Vereins aus seinem Landesverband */
export function oberligaOf(verband: string, short: string): string {
  if (verband === 'by') return NORD.has(short) ? 'by-nord' : 'by-sued'
  return VERBAND_OBERLIGA[verband] ?? 'by-sued'
}

// [Name, Kurzname, Kürzel, Farbe 1, Farbe 2, Stärke, Stadion, Plätze, Merkmale (Verbandskürzel, 'ii' = zweite Mannschaft)]
type Row = [string, string, string, string, string, number, string?, number?, string?]

function rows(list: Row[], verband = '', oberliga = ''): ClubSeed[] {
  return list.map(([name, short, abbr, c1, c2, rating, stadium, capacity, flags = '']) => {
    const tokens = flags.split(',').filter(Boolean)
    const v = tokens.find((t) => t !== 'ii') ?? verband
    return {
      name,
      short,
      abbr,
      colors: [c1, c2],
      rating,
      stadium: stadium || undefined,
      capacity: capacity || undefined,
      verband: v,
      oberliga: oberliga || oberligaOf(v, short),
      reserve: tokens.includes('ii'),
    }
  })
}

export const BUNDESLIGA = rows([
  ['FC Bayern München', 'Bayern', 'FCB', '#dc052d', '#ffffff', 86, 'Allianz Arena', 75024, 'by'],
  ['Borussia Dortmund', 'Dortmund', 'BVB', '#fde100', '#000000', 82, 'Signal Iduna Park', 81365, 'wf'],
  ['Bayer 04 Leverkusen', 'Leverkusen', 'B04', '#e32221', '#000000', 81, 'BayArena', 30210, 'mr'],
  ['RB Leipzig', 'Leipzig', 'RBL', '#ffffff', '#dd0741', 80, 'Red Bull Arena', 47069, 'sn'],
  ['Eintracht Frankfurt', 'Frankfurt', 'SGE', '#e1000f', '#000000', 79, 'Deutsche Bank Park', 58000, 'he'],
  ['VfB Stuttgart', 'Stuttgart', 'VFB', '#ffffff', '#e32219', 79, 'MHPArena', 60058, 'wt'],
  ['SC Freiburg', 'Freiburg', 'SCF', '#e2001a', '#ffffff', 77, 'Europa-Park Stadion', 34700, 'sb'],
  ['TSG Hoffenheim', 'Hoffenheim', 'TSG', '#1961b5', '#ffffff', 76, 'PreZero Arena', 30150, 'bd'],
  ['1. FSV Mainz 05', 'Mainz', 'M05', '#c3141e', '#ffffff', 75, 'MEWA Arena', 33305, 'sw'],
  ['VfL Wolfsburg', 'Wolfsburg', 'WOB', '#65b32e', '#ffffff', 75, 'Volkswagen Arena', 30000, 'ns'],
  ['Borussia Mönchengladbach', 'Gladbach', 'BMG', '#ffffff', '#1b1b1b', 74, 'Borussia-Park', 54042, 'nr'],
  ['SV Werder Bremen', 'Bremen', 'SVW', '#1d9053', '#ffffff', 74, 'Weserstadion', 42100, 'hb'],
  ['1. FC Union Berlin', 'Union', 'FCU', '#eb1923', '#ffffff', 73, 'Stadion An der Alten Försterei', 22012, 'be'],
  ['FC Augsburg', 'Augsburg', 'FCA', '#ba3733', '#ffffff', 72, 'WWK Arena', 30660, 'by'],
  ['1. FC Köln', 'Köln', 'KOE', '#ed1c24', '#ffffff', 72, 'RheinEnergieStadion', 50000, 'mr'],
  ['Hamburger SV', 'Hamburg', 'HSV', '#ffffff', '#0a3f86', 72, 'Volksparkstadion', 57000, 'hh'],
  ['FC St. Pauli', 'St. Pauli', 'STP', '#624839', '#ffffff', 71, 'Millerntor-Stadion', 29546, 'hh'],
  ['1. FC Heidenheim 1846', 'Heidenheim', 'FCH', '#e2001a', '#003b79', 70, 'Voith-Arena', 15000, 'wt'],
])

export const ZWEITE_BUNDESLIGA = rows([
  ['FC Schalke 04', 'Schalke', 'S04', '#004d9d', '#ffffff', 69, 'Veltins-Arena', 62271, 'wf'],
  ['Hertha BSC', 'Hertha', 'BSC', '#005ca9', '#ffffff', 69, 'Olympiastadion Berlin', 74475, 'be'],
  ['VfL Bochum', 'Bochum', 'BOC', '#005ca9', '#ffffff', 68, 'Vonovia Ruhrstadion', 26000, 'wf'],
  ['Holstein Kiel', 'Kiel', 'KSV', '#003b8e', '#ffffff', 68, 'Holstein-Stadion', 15034, 'sh'],
  ['Hannover 96', 'Hannover', 'H96', '#c8102e', '#000000', 68, 'Heinz von Heiden Arena', 49000, 'ns'],
  ['1. FC Kaiserslautern', 'Kaiserslautern', 'FCK', '#e00017', '#ffffff', 68, 'Fritz-Walter-Stadion', 49327, 'sw'],
  ['Fortuna Düsseldorf', 'Düsseldorf', 'F95', '#e3001b', '#ffffff', 68, 'Merkur Spiel-Arena', 54600, 'nr'],
  ['SV Darmstadt 98', 'Darmstadt', 'D98', '#004e9e', '#ffffff', 67, 'Merck-Stadion am Böllenfalltor', 17810, 'he'],
  ['1. FC Nürnberg', 'Nürnberg', 'FCN', '#aa1e2e', '#000000', 67, 'Max-Morlock-Stadion', 50000, 'by'],
  ['SC Paderborn 07', 'Paderborn', 'SCP', '#003a7d', '#000000', 67, 'Home Deluxe Arena', 15000, 'wf'],
  ['1. FC Magdeburg', 'Magdeburg', 'FCM', '#005ca9', '#ffffff', 67, 'Avnet Arena', 30098, 'st'],
  ['Karlsruher SC', 'Karlsruhe', 'KSC', '#004c99', '#ffffff', 66, 'BBBank Wildpark', 34302, 'bd'],
  ['SV Elversberg', 'Elversberg', 'SVE', '#000000', '#ffffff', 66, 'Ursapharm-Arena an der Kaiserlinde', 10000, 'sl'],
  ['Arminia Bielefeld', 'Bielefeld', 'DSC', '#005ca9', '#000000', 66, 'SchücoArena', 26515, 'wf'],
  ['Dynamo Dresden', 'Dresden', 'SGD', '#fcdc00', '#000000', 66, 'Rudolf-Harbig-Stadion', 32066, 'sn'],
  ['SpVgg Greuther Fürth', 'Fürth', 'SGF', '#00843d', '#ffffff', 65, 'Sportpark Ronhof Thomas Sommer', 16626, 'by'],
  ['Preußen Münster', 'Münster', 'PRM', '#008a46', '#ffffff', 64, 'LVM-Preußenstadion', 14300, 'wf'],
  ['Eintracht Braunschweig', 'Braunschweig', 'EBS', '#ffd400', '#003f87', 64, 'Eintracht-Stadion', 23325, 'ns'],
])

export const DRITTE_LIGA = rows([
  ['SSV Jahn Regensburg', 'Regensburg', 'SSV', '#d71920', '#ffffff', 62, 'Jahnstadion Regensburg', 15210, 'by'],
  ['SSV Ulm 1846', 'Ulm', 'ULM', '#000000', '#ffffff', 62, 'Donaustadion', 17400, 'wt'],
  ['1. FC Saarbrücken', 'Saarbrücken', 'FCS', '#00539f', '#000000', 62, 'Ludwigsparkstadion', 16003, 'sl'],
  ['TSV 1860 München', '1860', 'M60', '#2a7ab8', '#ffffff', 61, 'Grünwalder Stadion', 15000, 'by'],
  ['FC Energie Cottbus', 'Cottbus', 'FCE', '#e30613', '#ffffff', 61, 'LEAG Energie Stadion', 22528, 'bb'],
  ['F.C. Hansa Rostock', 'Rostock', 'HRO', '#00509d', '#ffffff', 61, 'Ostseestadion', 29000, 'mv'],
  ['MSV Duisburg', 'Duisburg', 'MSV', '#005ca9', '#ffffff', 60, 'Schauinsland-Reisen-Arena', 31500, 'nr'],
  ['Alemannia Aachen', 'Aachen', 'AAC', '#ffd600', '#000000', 60, 'Tivoli', 32960, 'mr'],
  ['Rot-Weiss Essen', 'Essen', 'RWE', '#e2001a', '#ffffff', 60, 'Stadion an der Hafenstraße', 19962, 'nr'],
  ['VfL Osnabrück', 'Osnabrück', 'OSN', '#6d2c91', '#ffffff', 60, 'Bremer Brücke', 15741, 'ns'],
  ['SV Wehen Wiesbaden', 'Wiesbaden', 'SWW', '#e2001a', '#000000', 60, 'BRITA-Arena', 15295, 'he'],
  ['FC Ingolstadt 04', 'Ingolstadt', 'FCI', '#e30613', '#1a1a1a', 60, 'Audi Sportpark', 15200, 'by'],
  ['SC Verl', 'Verl', 'VER', '#000000', '#ffffff', 59, 'Sportclub Arena', 5207, 'wf'],
  ['SV Waldhof Mannheim', 'Mannheim', 'WMA', '#003c8f', '#000000', 59, 'Carl-Benz-Stadion', 24302, 'bd'],
  ['FC Erzgebirge Aue', 'Aue', 'AUE', '#6a1f80', '#ffffff', 58, 'Erzgebirgsstadion', 15500, 'sn'],
  ['FC Viktoria Köln', 'Viktoria Köln', 'VIK', '#e30613', '#ffffff', 58, 'Sportpark Höhenberg', 8343, 'mr'],
  ['VfB Stuttgart II', 'Stuttgart II', 'VF2', '#ffffff', '#e32219', 57, 'GAZi-Stadion auf der Waldau', 11410, 'wt,ii'],
  ['TSG Hoffenheim II', 'Hoffenheim II', 'TS2', '#1961b5', '#ffffff', 57, 'Dietmar-Hopp-Stadion', 6350, 'bd,ii'],
  ['1. FC Schweinfurt 05', 'Schweinfurt', 'S05', '#00843d', '#ffffff', 56, 'Sachs-Stadion', 15060, 'by'],
  ['TSV Havelse', 'Havelse', 'HAV', '#004b93', '#ffffff', 56, '', 0, 'ns'],
])

// ------------------------------------------------------------ Regionalligen

const RL_BAYERN = rows([
  ['SpVgg Unterhaching', 'Unterhaching', 'UHA', '#e2001a', '#003b79', 56, 'uhlsport PARK', 15053],
  ['Würzburger Kickers', 'Würzburg', 'FWK', '#e2001a', '#ffffff', 55, 'Dallenbergstadion', 13090],
  ['FC Bayern München II', 'Bayern II', 'FB2', '#dc052d', '#ffffff', 55, 'Grünwalder Stadion', 15000, 'ii'],
  ['SV Wacker Burghausen', 'Burghausen', 'WAC', '#1d1d1b', '#ffffff', 53, 'Wacker-Arena', 10000],
  ['SpVgg Bayreuth', 'Bayreuth', 'SBT', '#fdd800', '#000000', 52, 'Hans-Walter-Wild-Stadion', 21500],
  ['FV Illertissen', 'Illertissen', 'FVI', '#1d1d1b', '#ffffff', 53],
  ['Viktoria Aschaffenburg', 'Aschaffenburg', 'VIA', '#004b93', '#ffffff', 53, 'Stadion am Schönbusch', 15000],
  ['DJK Vilzing', 'Vilzing', 'VIL', '#00843d', '#ffffff', 52],
  ['1. FC Nürnberg II', 'Nürnberg II', 'FN2', '#aa1e2e', '#000000', 52, '', 0, 'ii'],
  ['TSV Aubstadt', 'Aubstadt', 'AUB', '#e2001a', '#ffffff', 51],
  ['SpVgg Ansbach 09', 'Ansbach', 'ANS', '#e2001a', '#ffffff', 51],
  ['SpVgg Greuther Fürth II', 'Fürth II', 'GF2', '#00843d', '#ffffff', 51, '', 0, 'ii'],
  ['FC Augsburg II', 'Augsburg II', 'FA2', '#ba3733', '#ffffff', 51, '', 0, 'ii'],
  ['TSV Buchbach', 'Buchbach', 'BUB', '#00843d', '#ffffff', 50],
  ['VfB Eichstätt', 'Eichstätt', 'EIC', '#e2001a', '#ffffff', 50],
  ['SpVgg Hankofen-Hailing', 'Hankofen', 'HAN', '#004b93', '#ffffff', 50],
  ['TSV Schwaben Augsburg', 'Schwaben Augsburg', 'TSA', '#6a1f80', '#ffffff', 50],
  ['Türkgücü München', 'Türkgücü', 'TGM', '#e2001a', '#ffffff', 50],
], 'by')

const RL_NORD = rows([
  ['SV Meppen', 'Meppen', 'SVM', '#004b93', '#ffffff', 55, 'Hänsch-Arena', 13815, 'ns'],
  ['VfB Lübeck', 'Lübeck', 'VFL', '#00843d', '#ffffff', 54, 'Stadion an der Lohmühle', 17849, 'sh'],
  ['VfB Oldenburg', 'Oldenburg', 'VFO', '#004b93', '#ffffff', 53, 'Marschwegstadion', 15200, 'ns'],
  ['Hannover 96 II', 'Hannover II', 'H92', '#c8102e', '#000000', 53, '', 0, 'ns,ii'],
  ['SV Werder Bremen II', 'Bremen II', 'SW2', '#1d9053', '#ffffff', 52, '', 0, 'hb,ii'],
  ['Hamburger SV II', 'Hamburg II', 'HS2', '#ffffff', '#0a3f86', 52, '', 0, 'hh,ii'],
  ['FC St. Pauli II', 'St. Pauli II', 'SP2', '#624839', '#ffffff', 51, '', 0, 'hh,ii'],
  ['Holstein Kiel II', 'Kiel II', 'KS2', '#003b8e', '#ffffff', 51, '', 0, 'sh,ii'],
  ['SC Weiche Flensburg 08', 'Weiche Flensburg', 'WEI', '#004b93', '#e2001a', 52, 'Manfred-Werner-Stadion', 4000, 'sh'],
  ['1. FC Phönix Lübeck', 'Phönix Lübeck', 'PHÖ', '#000000', '#ffd400', 51, '', 0, 'sh'],
  ['Kickers Emden', 'Emden', 'EMD', '#004b93', '#ffffff', 51, 'Ostfriesland-Stadion', 7200, 'ns'],
  ['FC Eintracht Norderstedt', 'Norderstedt', 'NOR', '#004b93', '#ffffff', 51, 'Edmund-Plambeck-Stadion', 5068, 'sh'],
  ['SV Drochtersen/Assel', 'Drochtersen', 'D/A', '#e2001a', '#ffffff', 51, 'Kehdinger Stadion', 3000, 'ns'],
  ['TuS Blau-Weiß Lohne', 'Lohne', 'LOH', '#004b93', '#ffffff', 50, '', 0, 'ns'],
  ['SSV Jeddeloh', 'Jeddeloh', 'JED', '#e2001a', '#000000', 50, '', 0, 'ns'],
  ['SV Atlas Delmenhorst', 'Delmenhorst', 'ATL', '#004b93', '#ffd400', 50, 'Stadion an der Düsternortstraße', 6000, 'ns'],
  ['1. FC Germania Egestorf/Langreder', 'Egestorf', 'EGE', '#00843d', '#ffffff', 49, '', 0, 'ns'],
  ['Bremer SV', 'Bremer SV', 'BSV', '#004b93', '#ffffff', 49, 'Stadion am Panzenberg', 5500, 'hb'],
])

const RL_NORDOST = rows([
  ['1. FC Lokomotive Leipzig', 'Lok Leipzig', 'LOK', '#004b93', '#ffd400', 55, 'Bruno-Plache-Stadion', 10900, 'sn'],
  ['FC Carl Zeiss Jena', 'Jena', 'FCC', '#004b93', '#ffd400', 55, 'Ernst-Abbe-Sportfeld', 15000, 'th'],
  ['Hallescher FC', 'Halle', 'HFC', '#e2001a', '#ffffff', 54, 'Leuna-Chemie-Stadion', 15057, 'st'],
  ['Chemnitzer FC', 'Chemnitz', 'CFC', '#6cace4', '#ffffff', 54, 'Stadion an der Gellertstraße', 15000, 'sn'],
  ['BFC Dynamo', 'BFC', 'BFC', '#8b1a2b', '#ffffff', 53, 'Sportforum Hohenschönhausen', 10000, 'be'],
  ['FSV Zwickau', 'Zwickau', 'FSV', '#e2001a', '#ffffff', 53, 'GGZ-Arena', 10134, 'sn'],
  ['FC Rot-Weiß Erfurt', 'Erfurt', 'RWE', '#e2001a', '#ffffff', 53, 'Steigerwaldstadion', 18599, 'th'],
  ['VSG Altglienicke', 'Altglienicke', 'VSG', '#000000', '#ffffff', 52, '', 0, 'be'],
  ['BSG Chemie Leipzig', 'Chemie Leipzig', 'BSG', '#00843d', '#ffffff', 52, 'Alfred-Kunze-Sportpark', 4999, 'sn'],
  ['Greifswalder FC', 'Greifswald', 'GFC', '#004b93', '#ffffff', 52, 'Volksstadion', 6000, 'mv'],
  ['Hertha BSC II', 'Hertha II', 'BS2', '#005ca9', '#ffffff', 51, '', 0, 'be,ii'],
  ['SV Babelsberg 03', 'Babelsberg', 'SVB', '#004b93', '#ffffff', 51, 'Karl-Liebknecht-Stadion', 10499, 'bb'],
  ['ZFC Meuselwitz', 'Meuselwitz', 'ZFC', '#004b93', '#ffffff', 51, 'Bluechip-Arena', 3000, 'th'],
  ['FSV 63 Luckenwalde', 'Luckenwalde', 'LUC', '#e2001a', '#ffffff', 50, 'Werner-Seelenbinder-Stadion', 5000, 'bb'],
  ['F.C. Hansa Rostock II', 'Rostock II', 'HR2', '#00509d', '#ffffff', 50, '', 0, 'mv,ii'],
  ['1. FC Magdeburg II', 'Magdeburg II', 'FM2', '#005ca9', '#ffffff', 50, '', 0, 'st,ii'],
  ['BFC Preussen', 'BFC Preussen', 'PRE', '#000000', '#ffffff', 49, '', 0, 'be'],
  ['FC Eilenburg', 'Eilenburg', 'EIL', '#e2001a', '#ffffff', 49, 'Ilburg-Stadion', 3000, 'sn'],
])

const RL_WEST = rows([
  ['Rot-Weiß Oberhausen', 'Oberhausen', 'RWO', '#e2001a', '#ffffff', 54, 'Stadion Niederrhein', 21318, 'nr'],
  ['Borussia Dortmund II', 'Dortmund II', 'BV2', '#fde100', '#000000', 54, 'Stadion Rote Erde', 9999, 'wf,ii'],
  ['Wuppertaler SV', 'Wuppertal', 'WSV', '#e2001a', '#004b93', 53, 'Stadion am Zoo', 23067, 'nr'],
  ['SC Fortuna Köln', 'Fortuna Köln', 'FKÖ', '#e2001a', '#ffffff', 53, 'Südstadion', 11748, 'mr'],
  ['KFC Uerdingen 05', 'Uerdingen', 'KFC', '#e2001a', '#004b93', 52, 'Grotenburg-Stadion', 12000, 'nr'],
  ['1. FC Köln II', 'Köln II', 'KÖ2', '#ed1c24', '#ffffff', 52, '', 0, 'mr,ii'],
  ['Borussia Mönchengladbach II', 'Gladbach II', 'BM2', '#ffffff', '#1b1b1b', 52, '', 0, 'nr,ii'],
  ['FC Schalke 04 II', 'Schalke II', 'S02', '#004d9d', '#ffffff', 52, '', 0, 'wf,ii'],
  ['Sportfreunde Lotte', 'Lotte', 'LOT', '#004b93', '#ffffff', 52, 'Stadion am Lotter Kreuz', 10059, 'wf'],
  ['SV Rödinghausen', 'Rödinghausen', 'RÖD', '#004b93', '#ffffff', 52, 'Häcker Wiehenstadion', 3000, 'wf'],
  ['1. FC Bocholt', 'Bocholt', 'BOH', '#004b93', '#ffffff', 51, 'Hünting', 4000, 'nr'],
  ['FC Gütersloh', 'Gütersloh', 'FCG', '#004b93', '#ffffff', 51, 'Heidewaldstadion', 12500, 'wf'],
  ['SC Wiedenbrück', 'Wiedenbrück', 'SCW', '#00843d', '#ffffff', 51, 'Jahnstadion Wiedenbrück', 5000, 'wf'],
  ['SC Paderborn 07 II', 'Paderborn II', 'SP7', '#003a7d', '#000000', 50, '', 0, 'wf,ii'],
  ['Fortuna Düsseldorf II', 'Düsseldorf II', 'F92', '#e3001b', '#ffffff', 50, '', 0, 'nr,ii'],
  ['Sportfreunde Siegen', 'Siegen', 'SFS', '#e2001a', '#ffffff', 50, 'Leimbachstadion', 18500, 'wf'],
  ['Bonner SC', 'Bonn', 'BSC', '#e2001a', '#000000', 50, 'Sportpark Nord', 10164, 'mr'],
  ['Türkspor Dortmund', 'Türkspor Dortmund', 'TÜD', '#e2001a', '#ffffff', 49, '', 0, 'wf'],
])

const RL_SUEDWEST = rows([
  ['Kickers Offenbach', 'Offenbach', 'OFC', '#e2001a', '#ffffff', 55, 'Stadion Bieberer Berg', 20500, 'he'],
  ['SV Sandhausen', 'Sandhausen', 'SVS', '#000000', '#ffffff', 55, 'BWT-Stadion am Hardtwald', 15414, 'bd'],
  ['Stuttgarter Kickers', 'Kickers', 'SKI', '#004b93', '#ffffff', 54, 'GAZi-Stadion auf der Waldau', 11410, 'wt'],
  ['FC 08 Homburg', 'Homburg', 'HOM', '#00843d', '#ffffff', 53, 'Waldstadion Homburg', 16488, 'sl'],
  ['KSV Hessen Kassel', 'Kassel', 'KSV', '#e2001a', '#ffffff', 53, 'Auestadion', 18737, 'he'],
  ['SV Eintracht Trier 05', 'Trier', 'SVE', '#004b93', '#000000', 52, 'Moselstadion', 10254, 'rl'],
  ['FSV Frankfurt', 'FSV Frankfurt', 'FSV', '#004b93', '#000000', 52, 'PSD Bank Arena', 12542, 'he'],
  ['SGV Freiberg', 'Freiberg', 'SGV', '#004b93', '#ffffff', 52, 'Wasen-Stadion', 3000, 'wt'],
  ['TSV Steinbach Haiger', 'Steinbach Haiger', 'TSV', '#004b93', '#ffffff', 52, 'Sibre-Sportzentrum Haarwasen', 4000, 'he'],
  ['Eintracht Frankfurt II', 'Frankfurt II', 'SG2', '#e1000f', '#000000', 52, '', 0, 'he,ii'],
  ['1. FSV Mainz 05 II', 'Mainz II', 'M02', '#c3141e', '#ffffff', 52, '', 0, 'sw,ii'],
  ['SC Freiburg II', 'Freiburg II', 'SC2', '#e2001a', '#ffffff', 52, 'Dreisamstadion', 24000, 'sb,ii'],
  ['FC-Astoria Walldorf', 'Walldorf', 'FCA', '#004b93', '#ffffff', 51, 'Dietmar-Hopp-Sportpark', 2500, 'bd'],
  ['SG Barockstadt Fulda-Lehnerz', 'Fulda', 'SGB', '#004b93', '#ffffff', 51, 'Sportpark Johannisau', 6000, 'he'],
  ['FK Pirmasens', 'Pirmasens', 'FKP', '#004b93', '#ffffff', 51, 'Sportpark Husterhöhe', 10000, 'sw'],
  ['Bahlinger SC', 'Bahlingen', 'BSC', '#e2001a', '#ffffff', 50, 'Kaiserstuhlstadion', 4000, 'sb'],
  ['1. Göppinger SV', 'Göppingen', 'GSV', '#e2001a', '#000000', 50, 'EWS-Arena', 5000, 'wt'],
  ['1. FC Kaiserslautern II', 'Kaiserslautern II', 'FK2', '#e00017', '#ffffff', 49, '', 0, 'sw,ii'],
])

export const REGIONALLIGEN: Record<RegionalligaId, ClubSeed[]> = {
  bayern: RL_BAYERN,
  nord: RL_NORD,
  nordost: RL_NORDOST,
  west: RL_WEST,
  suedwest: RL_SUEDWEST,
}

export { REGIONALLIGA_NAMES }

// ------------------------------------------------------------ Oberligen

const BAYERNLIGA_SUED = rows([
  ['TSV Kottern', 'Kottern', 'KOT', '#e2001a', '#ffffff', 49],
  ['FC Memmingen', 'Memmingen', 'MEM', '#e2001a', '#ffffff', 49],
  ['TSV 1860 Rosenheim', 'Rosenheim', 'ROS', '#00843d', '#ffffff', 48],
  ['SV Kirchanger', 'Kirchanger', 'KIR', '#004b93', '#ffffff', 48],
  ['TSV Landsberg', 'Landsberg', 'LAN', '#e2001a', '#ffffff', 48],
  ['SV Heimstetten', 'Heimstetten', 'HEI', '#e2001a', '#000000', 47],
  ['1. FC Sonthofen', 'Sonthofen', 'SON', '#004b93', '#ffffff', 47],
  ['FC Pipinsried', 'Pipinsried', 'PIP', '#000000', '#ffffff', 46],
  ['TSV Schwabmünchen', 'Schwabmünchen', 'SMÜ', '#004b93', '#ffffff', 46],
  ['TuS Holzkirchen', 'Holzkirchen', 'HOL', '#00843d', '#ffffff', 46],
  ['TSV 1865 Dachau', 'Dachau', 'DAC', '#e2001a', '#ffffff', 45],
  ['SpVgg Landshut', 'Landshut', 'LSH', '#004b93', '#ffffff', 45],
  ['FC Ismaning', 'Ismaning', 'ISM', '#e2001a', '#ffffff', 45],
  ['FC Deisenhofen', 'Deisenhofen', 'DEI', '#004b93', '#ffd400', 44],
  ['SV Erlbach', 'Erlbach', 'ERL', '#00843d', '#ffffff', 44],
  ['SV Pullach', 'Pullach', 'PUL', '#e2001a', '#ffffff', 44],
  ['FC Gundelfingen', 'Gundelfingen', 'GUN', '#004b93', '#ffffff', 43],
  ['TSV Nördlingen', 'Nördlingen', 'NÖR', '#e2001a', '#ffffff', 43],
], 'by', 'by-sued')

const BAYERNLIGA_NORD = rows([
  ['DJK Gebenbach', 'Gebenbach', 'GEB', '#00843d', '#ffffff', 49],
  ['TSV Kornburg', 'Kornburg', 'KOR', '#e2001a', '#ffffff', 48],
  ['ASV Cham', 'Cham', 'CHA', '#e2001a', '#ffffff', 48],
  ['SC Eltersdorf', 'Eltersdorf', 'ELT', '#004b93', '#ffffff', 48],
  ['ATSV Erlangen', 'Erlangen', 'ERG', '#e2001a', '#ffffff', 47],
  ['SV Donaustauf', 'Donaustauf', 'DON', '#004b93', '#ffffff', 47],
  ['TSV Großbardorf', 'Großbardorf', 'GRO', '#e2001a', '#ffffff', 47],
  ['1. FC Geesdorf', 'Geesdorf', 'GEE', '#004b93', '#ffffff', 46],
  ['SpVgg Jahn Forchheim', 'Forchheim', 'FOR', '#e2001a', '#ffffff', 46],
  ['Würzburger FV', 'Würzburger FV', 'WFV', '#e2001a', '#000000', 46],
  ['ASV Neumarkt', 'Neumarkt', 'NEU', '#e2001a', '#ffffff', 45],
  ['DJK Ammerthal', 'Ammerthal', 'AMM', '#00843d', '#ffffff', 45],
  ['SV Seligenporten', 'Seligenporten', 'SEL', '#e2001a', '#ffffff', 45],
  ['FC Coburg', 'Coburg', 'COB', '#004b93', '#ffffff', 44],
  ['TSV Neudrossenfeld', 'Neudrossenfeld', 'NDR', '#e2001a', '#ffffff', 44],
  ['TSV Abtswind', 'Abtswind', 'ABT', '#004b93', '#ffffff', 44],
  ['SpVgg Bayern Hof', 'Hof', 'HOF', '#e2001a', '#ffffff', 43],
  ['TSV Karlburg', 'Karlburg', 'KAR', '#00843d', '#ffffff', 43],
], 'by', 'by-nord')

const OL_BW = rows([
  ['1. CfR Pforzheim', 'Pforzheim', 'CFR', '#e2001a', '#ffffff', 50, 'Stadion im Brötzinger Tal', 7000, 'bd'],
  ['VfR Aalen', 'Aalen', 'VFR', '#000000', '#ffffff', 50, 'Centus-Arena', 14500, 'wt'],
  ['SSV Reutlingen 05', 'Reutlingen', 'SSV', '#e2001a', '#ffffff', 49, 'Stadion an der Kreuzeiche', 15228, 'wt'],
  ['FC Nöttingen', 'Nöttingen', 'NÖT', '#004b93', '#ffffff', 48, '', 0, 'bd'],
  ['VfR Mannheim', 'VfR Mannheim', 'VRM', '#004b93', '#e2001a', 48, 'Rhein-Neckar-Stadion', 12000, 'bd'],
  ['FC 08 Villingen', 'Villingen', 'FCV', '#000000', '#ffffff', 48, 'MS Technologie-Arena', 8000, 'sb'],
  ['TSG Backnang', 'Backnang', 'TSG', '#e2001a', '#ffffff', 47, '', 0, 'wt'],
  ['FV Ravensburg', 'Ravensburg', 'FVR', '#004b93', '#ffffff', 47, '', 0, 'wt'],
  ['SV Oberachern', 'Oberachern', 'SVO', '#e2001a', '#ffffff', 47, '', 0, 'sb'],
  ['1. FC Normannia Gmünd', 'Gmünd', 'NOR', '#004b93', '#ffffff', 46, '', 0, 'wt'],
  ['Offenburger FV', 'Offenburg', 'OFV', '#004b93', '#ffffff', 46, '', 0, 'sb'],
  ['Sportfreunde Dorfmerkingen', 'Dorfmerkingen', 'SFD', '#00843d', '#ffffff', 46, '', 0, 'wt'],
  ['FSV Hollenbach', 'Hollenbach', 'FSV', '#e2001a', '#ffffff', 45, '', 0, 'wt'],
  ['Neckarsulmer Sport-Union', 'Neckarsulm', 'NSU', '#e2001a', '#ffffff', 45, '', 0, 'wt'],
  ['Kehler FV', 'Kehl', 'KFV', '#004b93', '#ffffff', 45, '', 0, 'sb'],
  ['ATSV Mutschelbach', 'Mutschelbach', 'MUT', '#e2001a', '#ffffff', 44, '', 0, 'bd'],
  ['1. FC Rielasingen-Arlen', 'Rielasingen', 'RIE', '#004b93', '#ffffff', 44, '', 0, 'sb'],
  ['FC Zuzenhausen', 'Zuzenhausen', 'ZUZ', '#e2001a', '#ffffff', 43, '', 0, 'bd'],
])

const OL_HESSEN = rows([
  ['FC Gießen', 'Gießen', 'FCG', '#e2001a', '#ffffff', 49, 'Waldstadion Gießen', 6000],
  ['SC Hessen Dreieich', 'Dreieich', 'SCH', '#004b93', '#e2001a', 49],
  ['SV Rot-Weiß Walldorf', 'RW Walldorf', 'RWW', '#e2001a', '#ffffff', 48],
  ['Eintracht Stadtallendorf', 'Stadtallendorf', 'EST', '#004b93', '#ffffff', 48],
  ['KSV Baunatal', 'Baunatal', 'KSB', '#e2001a', '#ffffff', 47, 'Parkstadion Baunatal', 7000],
  ['Hünfelder SV', 'Hünfeld', 'HSV', '#004b93', '#ffffff', 47],
  ['SV Viktoria Griesheim', 'Griesheim', 'VGR', '#00843d', '#ffffff', 47],
  ['FC Eddersheim', 'Eddersheim', 'EDD', '#e2001a', '#ffffff', 46],
  ['SpVgg 05 Bad Homburg', 'Bad Homburg', 'HOM', '#e2001a', '#ffffff', 46],
  ['1. Hanauer FC 1893', 'Hanau', 'HFC', '#e2001a', '#ffffff', 46],
  ['SV Unter-Flockenbach', 'Unter-Flockenbach', 'UFL', '#004b93', '#ffffff', 45],
  ['Türk Gücü Friedberg', 'Friedberg', 'TGF', '#e2001a', '#ffffff', 45],
  ['FSV Fernwald', 'Fernwald', 'FER', '#00843d', '#ffffff', 45],
  ['VfB Ginsheim', 'Ginsheim', 'GIN', '#004b93', '#ffffff', 44],
  ['SV Buchonia Flieden', 'Flieden', 'FLI', '#00843d', '#ffffff', 44],
  ['SV Zeilsheim', 'Zeilsheim', 'ZEI', '#e2001a', '#000000', 44],
  ['FC Rot-Weiß Frankfurt', 'RW Frankfurt', 'RWF', '#e2001a', '#ffffff', 43],
  ['OSC Vellmar', 'Vellmar', 'OSC', '#004b93', '#ffffff', 43],
], 'he')

const OL_RPS = rows([
  ['TuS Koblenz', 'Koblenz', 'TUS', '#000000', '#e2001a', 49, 'Stadion Oberwerth', 9500, 'rl'],
  ['Wormatia Worms', 'Worms', 'WOR', '#e2001a', '#ffffff', 49, 'EWR-Arena', 6000, 'sw'],
  ['SV Elversberg II', 'Elversberg II', 'SE2', '#000000', '#ffffff', 48, '', 0, 'sl,ii'],
  ['FV Engers 07', 'Engers', 'FVE', '#e2001a', '#ffffff', 48, '', 0, 'rl'],
  ['FC Arminia 03 Ludwigshafen', 'Ludwigshafen', 'ARM', '#004b93', '#ffffff', 47, '', 0, 'sw'],
  ['TSV Schott Mainz', 'Schott Mainz', 'TSM', '#004b93', '#ffffff', 47, '', 0, 'sw'],
  ['FC Hertha Wiesbach', 'Wiesbach', 'WIE', '#004b93', '#ffffff', 47, '', 0, 'sl'],
  ['SV Röchling Völklingen', 'Völklingen', 'SVR', '#00843d', '#ffffff', 46, 'Hermann-Neuberger-Stadion', 6000, 'sl'],
  ['FC Karbach', 'Karbach', 'FCK', '#00843d', '#ffffff', 46, '', 0, 'rl'],
  ['SV Gonsenheim', 'Gonsenheim', 'SVG', '#004b93', '#ffffff', 46, '', 0, 'sw'],
  ['FV Diefflen', 'Diefflen', 'DIE', '#e2001a', '#ffffff', 45, '', 0, 'sl'],
  ['SV Auersmacher', 'Auersmacher', 'AUE', '#004b93', '#ffffff', 45, '', 0, 'sl'],
  ['FC Speyer 09', 'Speyer', 'SPE', '#ffd400', '#000000', 45, '', 0, 'sw'],
  ['SG 2000 Mülheim-Kärlich', 'Mülheim-Kärlich', 'SGM', '#004b93', '#ffffff', 44, '', 0, 'rl'],
  ['TuS Mechtersheim', 'Mechtersheim', 'MEC', '#e2001a', '#ffffff', 44, '', 0, 'sw'],
  ['FSV Jägersburg', 'Jägersburg', 'JÄG', '#00843d', '#ffffff', 44, '', 0, 'sl'],
  ['Alemannia Waldalgesheim', 'Waldalgesheim', 'WAL', '#ffd400', '#000000', 43, '', 0, 'sw'],
  ['FC Cosmos Koblenz', 'Cosmos Koblenz', 'COS', '#004b93', '#ffffff', 43, '', 0, 'rl'],
])

const OL_MITTELRHEIN = rows([
  ['FC Hennef 05', 'Hennef', 'HEN', '#e2001a', '#ffffff', 49],
  ['Siegburger SV 04', 'Siegburg', 'SIE', '#004b93', '#ffffff', 48],
  ['SV Bergisch Gladbach 09', 'Bergisch Gladbach', 'SVB', '#e2001a', '#ffffff', 48],
  ['FC Wegberg-Beeck', 'Wegberg-Beeck', 'WEG', '#e2001a', '#ffffff', 48],
  ['1. FC Düren', 'Düren', 'DÜR', '#004b93', '#ffffff', 47],
  ['VfL Alfter', 'Alfter', 'ALF', '#00843d', '#ffffff', 47],
  ['TV Herkenrath', 'Herkenrath', 'HER', '#004b93', '#ffffff', 47],
  ['Borussia Freialdenhoven', 'Freialdenhoven', 'FRE', '#000000', '#ffffff', 46],
  ['FC Hürth', 'Hürth', 'HÜR', '#e2001a', '#ffffff', 46],
  ['SV Eintracht Hohkeppel', 'Hohkeppel', 'HOH', '#004b93', '#ffffff', 46],
  ['Blau-Weiß Friesdorf', 'Friesdorf', 'FRI', '#004b93', '#ffffff', 45],
  ['SV Teutonia Weiden', 'Weiden', 'TEU', '#00843d', '#ffffff', 45],
  ['FC Pesch', 'Pesch', 'PES', '#e2001a', '#ffffff', 45],
  ['SpVg Frechen 20', 'Frechen', 'FRC', '#004b93', '#ffffff', 44],
  ['Viktoria Arnoldsweiler', 'Arnoldsweiler', 'ARN', '#00843d', '#ffffff', 44],
  ['Germania Windeck', 'Windeck', 'WIN', '#e2001a', '#ffffff', 44],
  ['FC Bergheim 2000', 'Bergheim', 'BER', '#004b93', '#ffffff', 43],
  ['VfL Vichttal', 'Vichttal', 'VIC', '#e2001a', '#ffffff', 43],
], 'mr')

const OL_NIEDERRHEIN = rows([
  ['SSVg Velbert', 'Velbert', 'SSV', '#e2001a', '#ffffff', 49],
  ['1. FC Kleve', 'Kleve', 'KLE', '#e2001a', '#ffffff', 49],
  ['Ratingen 04/19', 'Ratingen', 'RAT', '#004b93', '#ffffff', 48],
  ['ETB Schwarz-Weiß Essen', 'ETB SW Essen', 'ETB', '#000000', '#ffffff', 48, 'Uhlenkrugstadion', 9950],
  ['SpVg Schonnebeck', 'Schonnebeck', 'SCH', '#00843d', '#ffffff', 47],
  ['VfB Homberg', 'Homberg', 'VFB', '#004b93', '#ffffff', 47],
  ['TVD Velbert', 'TVD Velbert', 'TVD', '#00843d', '#ffffff', 47],
  ['FC Monheim', 'Monheim', 'MON', '#e2001a', '#ffffff', 46],
  ['SV Sonsbeck', 'Sonsbeck', 'SON', '#004b93', '#ffffff', 46],
  ['Sportfreunde Baumberg', 'Baumberg', 'BAU', '#004b93', '#ffffff', 46],
  ['TSV Meerbusch', 'Meerbusch', 'MEE', '#004b93', '#ffffff', 45],
  ['Cronenberger SC', 'Cronenberg', 'CSC', '#e2001a', '#ffffff', 45],
  ['SC St. Tönis 11/20', 'St. Tönis', 'STÖ', '#004b93', '#ffffff', 45],
  ['VfB 03 Hilden', 'Hilden', 'HIL', '#e2001a', '#ffffff', 44],
  ['Union Nettetal', 'Nettetal', 'NET', '#00843d', '#ffffff', 44],
  ['FC Kray', 'Kray', 'KRA', '#e2001a', '#ffffff', 44],
  ['Blau-Weiß Dingden', 'Dingden', 'DIN', '#004b93', '#ffffff', 43],
  ['1. FC Mönchengladbach', 'Mönchengladbach', 'FCM', '#004b93', '#ffffff', 43],
], 'nr')

const OL_WESTFALEN = rows([
  ['SV Lippstadt 08', 'Lippstadt', 'LIP', '#e2001a', '#ffffff', 49],
  ['SG Wattenscheid 09', 'Wattenscheid', 'SGW', '#000000', '#ffffff', 49, 'Lohrheidestadion', 16233],
  ['Westfalia Rhynern', 'Rhynern', 'RHY', '#e2001a', '#ffffff', 48],
  ['ASC 09 Dortmund', 'ASC Dortmund', 'ASC', '#004b93', '#ffffff', 48],
  ['TuS Ennepetal', 'Ennepetal', 'ENN', '#e2001a', '#ffffff', 48],
  ['Rot Weiss Ahlen', 'Ahlen', 'RWA', '#e2001a', '#ffffff', 47, 'Wersestadion', 10500],
  ['SpVgg Vreden', 'Vreden', 'VRE', '#e2001a', '#ffffff', 47],
  ['FC Eintracht Rheine', 'Rheine', 'RHE', '#004b93', '#ffffff', 47],
  ['1. FC Gievenbeck', 'Gievenbeck', 'GIE', '#e2001a', '#ffffff', 46],
  ['Hammer SpVg', 'Hamm', 'HSV', '#004b93', '#ffffff', 46],
  ['SV Schermbeck', 'Schermbeck', 'SCH', '#004b93', '#ffffff', 46],
  ['DJK TuS Hordel', 'Hordel', 'HOR', '#e2001a', '#ffffff', 45],
  ['Arminia Bielefeld II', 'Bielefeld II', 'DS2', '#005ca9', '#000000', 45, '', 0, 'ii'],
  ['SC Westfalia Herne', 'Herne', 'WHE', '#004b93', '#ffffff', 45, 'Stadion am Schloss Strünkede', 10000],
  ['Delbrücker SC', 'Delbrück', 'DEL', '#e2001a', '#ffffff', 44],
  ['TuS Erndtebrück', 'Erndtebrück', 'ERN', '#e2001a', '#ffffff', 44],
  ['Holzwickeder SC', 'Holzwickede', 'HSC', '#004b93', '#ffffff', 43],
  ['Preußen Münster II', 'Münster II', 'PR2', '#008a46', '#ffffff', 43, '', 0, 'ii'],
], 'wf')

const OL_NIEDERSACHSEN = rows([
  ['SV Lupo Martini Wolfsburg', 'Lupo Martini', 'LUP', '#004b93', '#e2001a', 49],
  ['VfV 06 Hildesheim', 'Hildesheim', 'VFV', '#e2001a', '#ffffff', 49],
  ['Eintracht Braunschweig II', 'Braunschweig II', 'EB2', '#ffd400', '#003f87', 48, '', 0, 'ii'],
  ['Lüneburger SK Hansa', 'Lüneburg', 'LSK', '#004b93', '#ffffff', 48],
  ['TuS Bersenbrück', 'Bersenbrück', 'BER', '#004b93', '#ffffff', 47],
  ['BSV Rehden', 'Rehden', 'REH', '#004b93', '#ffffff', 47],
  ['SV Ramlingen/Ehlershausen', 'Ramlingen', 'RAM', '#e2001a', '#ffffff', 47],
  ['Heeslinger SC', 'Heeslingen', 'HEE', '#004b93', '#ffffff', 46],
  ['MTV Eintracht Celle', 'Celle', 'CEL', '#e2001a', '#ffffff', 46],
  ['SC Spelle-Venhaus', 'Spelle', 'SPE', '#004b93', '#ffffff', 46],
  ['VfL Oldenburg', 'VfL Oldenburg', 'VOL', '#004b93', '#ffffff', 45],
  ['SV Arminia Hannover', 'Arminia Hannover', 'ARM', '#004b93', '#ffffff', 45],
  ['1. FC Wunstorf', 'Wunstorf', 'WUN', '#004b93', '#ffffff', 45],
  ['SSV Vorsfelde', 'Vorsfelde', 'VOR', '#e2001a', '#ffffff', 44],
  ['FC Eintracht Northeim', 'Northeim', 'NOR', '#004b93', '#ffffff', 44],
  ['Rotenburger SV', 'Rotenburg', 'ROT', '#e2001a', '#ffffff', 44],
  ['SV Holthausen Biene', 'Holthausen', 'HOL', '#00843d', '#ffffff', 43],
  ['Hannoverscher SC', 'Hannoverscher SC', 'HSC', '#000000', '#ffffff', 43],
], 'ns')

const OL_BREMEN = rows([
  ['FC Oberneuland', 'Oberneuland', 'OBE', '#e2001a', '#ffffff', 49],
  ['TB Uphusen', 'Uphusen', 'UPH', '#e2001a', '#ffffff', 48],
  ['Blumenthaler SV', 'Blumenthal', 'BLU', '#004b93', '#ffffff', 48],
  ['BSC Hastedt', 'Hastedt', 'HAS', '#004b93', '#ffffff', 47],
  ['Brinkumer SV', 'Brinkum', 'BRI', '#00843d', '#ffffff', 47],
  ['SV Hemelingen', 'Hemelingen', 'HEM', '#004b93', '#ffffff', 47],
  ['OSC Bremerhaven', 'Bremerhaven', 'OSC', '#004b93', '#ffffff', 46],
  ['Leher TS', 'Lehe', 'LTS', '#e2001a', '#ffffff', 46],
  ['FC Union 60 Bremen', 'Union 60', 'U60', '#004b93', '#ffffff', 46],
  ['Habenhauser FV', 'Habenhausen', 'HFV', '#e2001a', '#ffffff', 45],
  ['SFL Bremerhaven', 'SFL Bremerhaven', 'SFL', '#00843d', '#ffffff', 45],
  ['KSV Vatan Sport Bremen', 'Vatan Sport', 'VAT', '#e2001a', '#ffffff', 45],
  ['TuS Schwachhausen', 'Schwachhausen', 'SCH', '#004b93', '#ffffff', 44],
  ['SC Borgfeld', 'Borgfeld', 'BOR', '#00843d', '#ffffff', 44],
  ['ESC Geestemünde', 'Geestemünde', 'ESC', '#004b93', '#ffffff', 44],
  ['TSV Melchiorshausen', 'Melchiorshausen', 'MEL', '#00843d', '#ffffff', 43],
  ['SG Aumund-Vegesack', 'Vegesack', 'VEG', '#004b93', '#ffffff', 43],
  ['TSV Grolland', 'Grolland', 'GRO', '#e2001a', '#ffffff', 43],
], 'hb')

const OL_HAMBURG = rows([
  ['Altona 93', 'Altona', 'A93', '#000000', '#ffffff', 49, 'Adolf-Jäger-Kampfbahn', 8000],
  ['FC Teutonia 05 Ottensen', 'Ottensen', 'T05', '#004b93', '#ffffff', 49],
  ['TuS Dassendorf', 'Dassendorf', 'DAS', '#004b93', '#ffffff', 48],
  ['SC Victoria Hamburg', 'Victoria Hamburg', 'VIC', '#ffd400', '#004b93', 48, 'Stadion Hoheluft', 5000],
  ['FC Süderelbe', 'Süderelbe', 'SÜD', '#004b93', '#ffffff', 47],
  ['SC Concordia Hamburg', 'Concordia', 'CON', '#000000', '#ffffff', 47],
  ['Niendorfer TSV', 'Niendorf', 'NTS', '#004b93', '#ffffff', 47],
  ['USC Paloma', 'Paloma', 'PAL', '#004b93', '#ffffff', 46],
  ['SV Curslack-Neuengamme', 'Curslack', 'CUR', '#e2001a', '#ffffff', 46],
  ['TSV Sasel', 'Sasel', 'SAS', '#004b93', '#ffffff', 46],
  ['Hamm United', 'Hamm United', 'HAM', '#000000', '#ffd400', 45],
  ['Wedeler TSV', 'Wedel', 'WED', '#004b93', '#ffffff', 45],
  ['Bramfelder SV', 'Bramfeld', 'BRA', '#e2001a', '#ffffff', 45],
  ['SV Halstenbek-Rellingen', 'Halstenbek', 'HAL', '#004b93', '#ffffff', 44],
  ['SC Barmbek-Uhlenhorst', 'Barmbek-Uhlenhorst', 'BU', '#004b93', '#ffffff', 44],
  ['Klub Kosova', 'Kosova', 'KOS', '#004b93', '#ffd400', 44],
  ['Meiendorfer SV', 'Meiendorf', 'MEI', '#00843d', '#ffffff', 43],
  ['HEBC Hamburg', 'HEBC', 'HEB', '#e2001a', '#ffffff', 43],
], 'hh')

const OL_SH = rows([
  ['SV Todesfelde', 'Todesfelde', 'TOD', '#e2001a', '#ffffff', 49],
  ['PSV Neumünster', 'Neumünster', 'PSV', '#004b93', '#ffffff', 48],
  ['Heider SV', 'Heide', 'HEI', '#e2001a', '#ffffff', 48],
  ['Eckernförder SV', 'Eckernförde', 'ESV', '#004b93', '#ffffff', 47],
  ['VfB Lübeck II', 'Lübeck II', 'VL2', '#00843d', '#ffffff', 47, '', 0, 'ii'],
  ['TSB Flensburg', 'TSB Flensburg', 'TSB', '#004b93', '#ffffff', 47],
  ['SV Eichede', 'Eichede', 'EIC', '#00843d', '#ffffff', 46],
  ['FC Kilia Kiel', 'Kilia Kiel', 'KIL', '#004b93', '#ffffff', 46],
  ['Oldenburger SV', 'Oldenburger SV', 'OSV', '#e2001a', '#ffffff', 46],
  ['Eutin 08', 'Eutin', 'EUT', '#000000', '#ffffff', 45],
  ['Preetzer TSV', 'Preetz', 'PRE', '#e2001a', '#ffffff', 45],
  ['NTSV Strand 08', 'Strand', 'STR', '#004b93', '#ffffff', 45],
  ['TuS Rotenhof', 'Rotenhof', 'ROT', '#e2001a', '#ffffff', 44],
  ['Inter Türkspor Kiel', 'Türkspor Kiel', 'ITK', '#e2001a', '#ffffff', 44],
  ['TSV Bordesholm', 'Bordesholm', 'BOR', '#004b93', '#ffffff', 44],
  ['Husumer SV', 'Husum', 'HUS', '#e2001a', '#ffffff', 43],
  ['FC Dornbreite Lübeck', 'Dornbreite', 'DOR', '#00843d', '#ffffff', 43],
  ['SV Frisia 03 Risum-Lindholm', 'Risum-Lindholm', 'FRI', '#004b93', '#ffffff', 43],
], 'sh')

const OL_NOFV_NORD = rows([
  ['Tennis Borussia Berlin', 'TeBe', 'TEB', '#6a1f80', '#ffffff', 49, 'Mommsenstadion', 15005, 'be'],
  ['FC Viktoria 1889 Berlin', 'Viktoria Berlin', 'VIB', '#6cace4', '#ffffff', 49, 'Stadion Lichterfelde', 4300, 'be'],
  ['Berliner AK 07', 'BAK', 'BAK', '#e2001a', '#ffffff', 48, '', 0, 'be'],
  ['FSV Optik Rathenow', 'Rathenow', 'OPT', '#004b93', '#ffffff', 48, 'Vogelgesang', 4000, 'bb'],
  ['FC Mecklenburg Schwerin', 'Schwerin', 'FCM', '#004b93', '#ffffff', 47, '', 0, 'mv'],
  ['SV Tasmania Berlin', 'Tasmania', 'TAS', '#004b93', '#ffffff', 47, 'Werner-Seelenbinder-Sportpark', 3000, 'be'],
  ['Hertha 03 Zehlendorf', 'Zehlendorf', 'H03', '#004b93', '#ffffff', 47, '', 0, 'be'],
  ['SV Lichtenberg 47', 'Lichtenberg', 'L47', '#e2001a', '#ffffff', 46, 'Hans-Zoschke-Stadion', 10000, 'be'],
  ['Brandenburger SC Süd 05', 'Brandenburg', 'BSC', '#e2001a', '#ffffff', 46, '', 0, 'bb'],
  ['1. FC Neubrandenburg 04', 'Neubrandenburg', 'NBR', '#e2001a', '#ffffff', 46, 'Jahnstadion', 5000, 'mv'],
  ['MSV Pampow', 'Pampow', 'PAM', '#004b93', '#ffffff', 45, '', 0, 'mv'],
  ['Füchse Berlin', 'Füchse', 'FÜC', '#e2001a', '#ffffff', 45, '', 0, 'be'],
  ['SV Victoria Seelow', 'Seelow', 'SEE', '#004b93', '#ffffff', 45, '', 0, 'bb'],
  ['FSV Union Fürstenwalde', 'Fürstenwalde', 'UFW', '#e2001a', '#ffffff', 44, '', 0, 'bb'],
  ['BSV Eintracht Mahlsdorf', 'Mahlsdorf', 'MAH', '#004b93', '#ffffff', 44, '', 0, 'be'],
  ['Malchower SV', 'Malchow', 'MAL', '#00843d', '#ffffff', 44, '', 0, 'mv'],
  ['FC Strausberg', 'Strausberg', 'STR', '#e2001a', '#ffffff', 43, '', 0, 'bb'],
  ['CFC Hertha 06', 'Hertha 06', 'H06', '#004b93', '#ffffff', 43, '', 0, 'be'],
])

const OL_NOFV_SUED = rows([
  ['VfB Auerbach', 'Auerbach', 'VFB', '#00843d', '#ffffff', 49, '', 0, 'sn'],
  ['VFC Plauen', 'Plauen', 'VFC', '#e2001a', '#ffffff', 49, 'Vogtlandstadion', 12000, 'sn'],
  ['FC Einheit Rudolstadt', 'Rudolstadt', 'RUD', '#004b93', '#ffffff', 48, '', 0, 'th'],
  ['FSV Wacker 90 Nordhausen', 'Nordhausen', 'WAC', '#004b93', '#ffffff', 48, 'Albert-Kuntz-Sportpark', 8000, 'th'],
  ['Bischofswerdaer FV 08', 'Bischofswerda', 'BFV', '#004b93', '#ffffff', 47, '', 0, 'sn'],
  ['FC Grimma', 'Grimma', 'GRI', '#e2001a', '#ffffff', 47, '', 0, 'sn'],
  ['VfL Halle 96', 'VfL Halle', 'VFL', '#004b93', '#ffffff', 47, '', 0, 'st'],
  ['FSV Budissa Bautzen', 'Bautzen', 'BUD', '#e2001a', '#ffffff', 46, '', 0, 'sn'],
  ['SG Union Sandersdorf', 'Sandersdorf', 'USA', '#00843d', '#ffffff', 46, '', 0, 'st'],
  ['VfB Germania Halberstadt', 'Halberstadt', 'GER', '#004b93', '#ffffff', 46, 'Friedensstadion', 5000, 'st'],
  ['FC Carl Zeiss Jena II', 'Jena II', 'FC2', '#004b93', '#ffd400', 45, '', 0, 'th,ii'],
  ['SV 09 Arnstadt', 'Arnstadt', 'ARN', '#004b93', '#ffffff', 45, '', 0, 'th'],
  ['FC Oberlausitz Neugersdorf', 'Neugersdorf', 'FCO', '#004b93', '#ffffff', 45, '', 0, 'sn'],
  ['1. FC Romonta Amsdorf', 'Amsdorf', 'ROM', '#e2001a', '#ffffff', 44, '', 0, 'st'],
  ['FC Inter Leipzig', 'Inter Leipzig', 'INT', '#004b93', '#ffffff', 44, '', 0, 'sn'],
  ['SV Blau-Weiß Zorbau', 'Zorbau', 'ZOR', '#004b93', '#ffffff', 44, '', 0, 'st'],
  ['FSV Martinroda', 'Martinroda', 'MAR', '#e2001a', '#ffffff', 43, '', 0, 'th'],
  ['Wernigeröder SV Rot-Weiß', 'Wernigerode', 'WSV', '#e2001a', '#ffffff', 43, '', 0, 'st'],
])

export const OBERLIGA_CLUBS: Record<string, ClubSeed[]> = {
  'by-nord': BAYERNLIGA_NORD,
  'by-sued': BAYERNLIGA_SUED,
  bw: OL_BW,
  he: OL_HESSEN,
  rps: OL_RPS,
  mr: OL_MITTELRHEIN,
  nr: OL_NIEDERRHEIN,
  wf: OL_WESTFALEN,
  ns: OL_NIEDERSACHSEN,
  hb: OL_BREMEN,
  hh: OL_HAMBURG,
  sh: OL_SH,
  'nofv-nord': OL_NOFV_NORD,
  'nofv-sued': OL_NOFV_SUED,
}

/** Alle echten Vereine (für Namensabgleich, z. B. bei alten Spielständen) */
export const ALL_REAL_CLUBS: ClubSeed[] = [
  ...BUNDESLIGA,
  ...ZWEITE_BUNDESLIGA,
  ...DRITTE_LIGA,
  ...Object.values(REGIONALLIGEN).flat(),
  ...Object.values(OBERLIGA_CLUBS).flat(),
]

/** Vereinsformen für erzeugte Amateurvereine (mit Gewicht) */
export const CLUB_FORMS: [string, number][] = [
  ['TSV', 6], ['SV', 6], ['FC', 5], ['SpVgg', 3], ['DJK', 3], ['TuS', 2], ['SC', 2], ['ASV', 2],
  ['SG', 2], ['FSV', 1], ['1. FC', 1], ['TSG', 1], ['BSC', 1], ['VfB', 1], ['VfL', 1], ['TV', 1],
]

/** Vereinsformen im Norden und Osten (ohne DJK, mit typischen Formen der Region) */
export const CLUB_FORMS_NORTH_EAST: [string, number][] = [
  ['SV', 7], ['TSV', 5], ['FC', 5], ['SG', 3], ['VfB', 2], ['VfL', 2], ['TuS', 2], ['SC', 2],
  ['FSV', 2], ['MTV', 1], ['1. FC', 1], ['BSV', 1], ['TSG', 1], ['SpVgg', 1], ['Eintracht', 1], ['Blau-Weiß', 1],
]

/** Vereinsfarben für Amateurvereine */
export const AMATEUR_COLORS: [string, string][] = [
  ['#e2001a', '#ffffff'], ['#004b93', '#ffffff'], ['#00843d', '#ffffff'], ['#000000', '#ffffff'],
  ['#ffd400', '#000000'], ['#e2001a', '#000000'], ['#004b93', '#ffd400'], ['#6a1f80', '#ffffff'],
  ['#ffffff', '#e2001a'], ['#ffffff', '#004b93'], ['#ffffff', '#00843d'], ['#8b1a2b', '#ffffff'],
  ['#f39200', '#000000'], ['#6cace4', '#ffffff'],
]
