// Landesverbände, Oberligen und Regionalligen (Stand 2025/26, ohne Gewähr).
// Unterhalb der Oberliga hat jeder Verband eigene Ligennamen; die Vorlagen
// setzen Staffel ({s}), Region ({r}) und Kreis ({k}) der gewählten Region ein.

export type RegionalligaId = 'nord' | 'nordost' | 'west' | 'suedwest' | 'bayern'

export const REGIONALLIGA_NAMES: Record<RegionalligaId, string> = {
  nord: 'Regionalliga Nord',
  nordost: 'Regionalliga Nordost',
  west: 'Regionalliga West',
  suedwest: 'Regionalliga Südwest',
  bayern: 'Regionalliga Bayern',
}

export interface OberligaDef {
  id: string
  name: string
  short: string
  rl: RegionalligaId
}

export const OBERLIGEN: OberligaDef[] = [
  { id: 'by-nord', name: 'Bayernliga Nord', short: 'Bayernliga', rl: 'bayern' },
  { id: 'by-sued', name: 'Bayernliga Süd', short: 'Bayernliga', rl: 'bayern' },
  { id: 'bw', name: 'Oberliga Baden-Württemberg', short: 'Oberliga', rl: 'suedwest' },
  { id: 'he', name: 'Hessenliga', short: 'Hessenliga', rl: 'suedwest' },
  { id: 'rps', name: 'Oberliga Rheinland-Pfalz/Saar', short: 'Oberliga', rl: 'suedwest' },
  { id: 'mr', name: 'Mittelrheinliga', short: 'Mittelrheinliga', rl: 'west' },
  { id: 'nr', name: 'Oberliga Niederrhein', short: 'Oberliga', rl: 'west' },
  { id: 'wf', name: 'Oberliga Westfalen', short: 'Oberliga', rl: 'west' },
  { id: 'ns', name: 'Oberliga Niedersachsen', short: 'Oberliga', rl: 'nord' },
  { id: 'hb', name: 'Bremen-Liga', short: 'Bremen-Liga', rl: 'nord' },
  { id: 'hh', name: 'Oberliga Hamburg', short: 'Oberliga', rl: 'nord' },
  { id: 'sh', name: 'Oberliga Schleswig-Holstein', short: 'Oberliga', rl: 'nord' },
  { id: 'nofv-nord', name: 'NOFV-Oberliga Nord', short: 'Oberliga', rl: 'nordost' },
  { id: 'nofv-sued', name: 'NOFV-Oberliga Süd', short: 'Oberliga', rl: 'nordost' },
]

export interface VerbandDef {
  /** Kürzel, z. B. 'by' oder 'wf' */
  id: string
  /** Verbandsgebiet, z. B. „Westfalen“ */
  name: string
  /** Bundesland */
  land: string
  /** Landespokal */
  cup: string
  /** Kreis- oder Bezirkspokal (Vorlage) */
  localCup: string
  /** höchste Jugendliga des Verbands (ohne „A-Junioren-“) */
  youth: string
  /** Spielklassen 6–10: Name (Vorlage) und Kurzname */
  levels: [string, string][]
  /** Klasse unter der untersten Spielklasse */
  below: string
}

const K = (name: string, short: string): [string, string] => [name, short]

export const VERBAENDE: VerbandDef[] = [
  {
    id: 'by', name: 'Bayern', land: 'Bayern', cup: 'Toto-Pokal', localCup: 'Bezirkspokal {r}', youth: 'Bayernliga',
    levels: [K('Landesliga {s}', 'Landesliga'), K('Bezirksliga {r}', 'Bezirksliga'), K('Kreisliga {k}', 'Kreisliga'), K('Kreisklasse {k}', 'Kreisklasse'), K('A-Klasse {k}', 'A-Klasse')],
    below: 'B-Klasse',
  },
  {
    id: 'bd', name: 'Baden', land: 'Baden-Württemberg', cup: 'Badischer Pokal', localCup: 'Kreispokal {k}', youth: 'Verbandsliga Baden',
    levels: [K('Verbandsliga Baden', 'Verbandsliga'), K('Landesliga {s}', 'Landesliga'), K('Kreisliga {k}', 'Kreisliga'), K('Kreisklasse A {k}', 'Kreisklasse A'), K('Kreisklasse B {k}', 'Kreisklasse B')],
    below: 'Kreisklasse C',
  },
  {
    id: 'sb', name: 'Südbaden', land: 'Baden-Württemberg', cup: 'Südbadischer Pokal', localCup: 'Bezirkspokal {k}', youth: 'Verbandsliga Südbaden',
    levels: [K('Verbandsliga Südbaden', 'Verbandsliga'), K('Landesliga {s}', 'Landesliga'), K('Bezirksliga {k}', 'Bezirksliga'), K('Kreisliga A {k}', 'Kreisliga A'), K('Kreisliga B {k}', 'Kreisliga B')],
    below: 'Kreisliga C',
  },
  {
    id: 'wt', name: 'Württemberg', land: 'Baden-Württemberg', cup: 'Württembergischer Pokal', localCup: 'Bezirkspokal {k}', youth: 'Verbandsstaffel Württemberg',
    levels: [K('Verbandsliga Württemberg', 'Verbandsliga'), K('Landesliga {s}', 'Landesliga'), K('Bezirksliga {k}', 'Bezirksliga'), K('Kreisliga A {k}', 'Kreisliga A'), K('Kreisliga B {k}', 'Kreisliga B')],
    below: 'Kreisliga C',
  },
  {
    id: 'he', name: 'Hessen', land: 'Hessen', cup: 'Hessenpokal', localCup: 'Kreispokal {k}', youth: 'Hessenliga',
    levels: [K('Verbandsliga {s}', 'Verbandsliga'), K('Gruppenliga {k}', 'Gruppenliga'), K('Kreisoberliga {k}', 'Kreisoberliga'), K('Kreisliga A {k}', 'Kreisliga A'), K('Kreisliga B {k}', 'Kreisliga B')],
    below: 'Kreisliga C',
  },
  {
    id: 'rl', name: 'Rheinland', land: 'Rheinland-Pfalz', cup: 'Rheinlandpokal', localCup: 'Kreispokal {k}', youth: 'Rheinlandliga',
    levels: [K('Rheinlandliga', 'Rheinlandliga'), K('Bezirksliga {s}', 'Bezirksliga'), K('Kreisliga A {k}', 'Kreisliga A'), K('Kreisliga B {k}', 'Kreisliga B'), K('Kreisliga C {k}', 'Kreisliga C')],
    below: 'Kreisliga D',
  },
  {
    id: 'sw', name: 'Südwest', land: 'Rheinland-Pfalz', cup: 'Verbandspokal Südwest', localCup: 'Kreispokal {k}', youth: 'Verbandsliga Südwest',
    levels: [K('Verbandsliga Südwest', 'Verbandsliga'), K('Landesliga {s}', 'Landesliga'), K('Bezirksliga {r}', 'Bezirksliga'), K('A-Klasse {k}', 'A-Klasse'), K('B-Klasse {k}', 'B-Klasse')],
    below: 'C-Klasse',
  },
  {
    id: 'sl', name: 'Saarland', land: 'Saarland', cup: 'Saarlandpokal', localCup: 'Kreispokal {k}', youth: 'Saarlandliga',
    levels: [K('Saarlandliga', 'Saarlandliga'), K('Verbandsliga {s}', 'Verbandsliga'), K('Landesliga {s}', 'Landesliga'), K('Bezirksliga {k}', 'Bezirksliga'), K('Kreisliga A {k}', 'Kreisliga A')],
    below: 'Kreisliga B',
  },
  {
    id: 'mr', name: 'Mittelrhein', land: 'Nordrhein-Westfalen', cup: 'Mittelrheinpokal', localCup: 'Kreispokal {k}', youth: 'Mittelrheinliga',
    levels: [K('Landesliga Mittelrhein {s}', 'Landesliga'), K('Bezirksliga {r}', 'Bezirksliga'), K('Kreisliga A {k}', 'Kreisliga A'), K('Kreisliga B {k}', 'Kreisliga B'), K('Kreisliga C {k}', 'Kreisliga C')],
    below: 'Kreisliga D',
  },
  {
    id: 'nr', name: 'Niederrhein', land: 'Nordrhein-Westfalen', cup: 'Niederrheinpokal', localCup: 'Kreispokal {k}', youth: 'Niederrheinliga',
    levels: [K('Landesliga Niederrhein {s}', 'Landesliga'), K('Bezirksliga {r}', 'Bezirksliga'), K('Kreisliga A {k}', 'Kreisliga A'), K('Kreisliga B {k}', 'Kreisliga B'), K('Kreisliga C {k}', 'Kreisliga C')],
    below: 'Kreisliga D',
  },
  {
    id: 'wf', name: 'Westfalen', land: 'Nordrhein-Westfalen', cup: 'Westfalenpokal', localCup: 'Kreispokal {k}', youth: 'Westfalenliga',
    levels: [K('Westfalenliga {s}', 'Westfalenliga'), K('Landesliga {r}', 'Landesliga'), K('Bezirksliga {k}', 'Bezirksliga'), K('Kreisliga A {k}', 'Kreisliga A'), K('Kreisliga B {k}', 'Kreisliga B')],
    below: 'Kreisliga C',
  },
  {
    id: 'ns', name: 'Niedersachsen', land: 'Niedersachsen', cup: 'Niedersachsenpokal', localCup: 'Kreispokal {k}', youth: 'Niedersachsenliga',
    levels: [K('Landesliga {r}', 'Landesliga'), K('Bezirksliga {r}', 'Bezirksliga'), K('Kreisliga {k}', 'Kreisliga'), K('1. Kreisklasse {k}', '1. Kreisklasse'), K('2. Kreisklasse {k}', '2. Kreisklasse')],
    below: '3. Kreisklasse',
  },
  {
    id: 'hb', name: 'Bremen', land: 'Bremen', cup: 'Bremer Landespokal', localCup: 'Kreispokal {k}', youth: 'Bremen-Liga',
    levels: [K('Landesliga Bremen', 'Landesliga'), K('Bezirksliga Bremen', 'Bezirksliga'), K('Kreisliga A Bremen', 'Kreisliga A'), K('Kreisliga B Bremen', 'Kreisliga B'), K('Kreisliga C Bremen', 'Kreisliga C')],
    below: 'Kreisliga D',
  },
  {
    id: 'hh', name: 'Hamburg', land: 'Hamburg', cup: 'Hamburger Pokal', localCup: 'Bezirkspokal {k}', youth: 'Oberliga Hamburg',
    levels: [K('Landesliga {s}', 'Landesliga'), K('Bezirksliga {k}', 'Bezirksliga'), K('Kreisliga {k}', 'Kreisliga'), K('Kreisklasse A {k}', 'Kreisklasse A'), K('Kreisklasse B {k}', 'Kreisklasse B')],
    below: 'Kreisklasse C',
  },
  {
    id: 'sh', name: 'Schleswig-Holstein', land: 'Schleswig-Holstein', cup: 'Landespokal Schleswig-Holstein', localCup: 'Kreispokal {k}', youth: 'Schleswig-Holstein-Liga',
    levels: [K('Landesliga {s}', 'Landesliga'), K('Verbandsliga {s}', 'Verbandsliga'), K('Kreisliga {k}', 'Kreisliga'), K('Kreisklasse A {k}', 'Kreisklasse A'), K('Kreisklasse B {k}', 'Kreisklasse B')],
    below: 'Kreisklasse C',
  },
  {
    id: 'be', name: 'Berlin', land: 'Berlin', cup: 'Berliner Landespokal', localCup: 'Bezirkspokal {k}', youth: 'Berlin-Liga',
    levels: [K('Berlin-Liga', 'Berlin-Liga'), K('Landesliga {s}', 'Landesliga'), K('Bezirksliga {s}', 'Bezirksliga'), K('Kreisliga A {s}', 'Kreisliga A'), K('Kreisliga B {s}', 'Kreisliga B')],
    below: 'Kreisliga C',
  },
  {
    id: 'bb', name: 'Brandenburg', land: 'Brandenburg', cup: 'Landespokal Brandenburg', localCup: 'Kreispokal {k}', youth: 'Brandenburgliga',
    levels: [K('Brandenburg-Liga', 'Brandenburg-Liga'), K('Landesliga {s}', 'Landesliga'), K('Landesklasse {s}', 'Landesklasse'), K('Kreisoberliga {k}', 'Kreisoberliga'), K('Kreisliga {k}', 'Kreisliga')],
    below: 'Kreisklasse',
  },
  {
    id: 'mv', name: 'Mecklenburg-Vorpommern', land: 'Mecklenburg-Vorpommern', cup: 'Landespokal Mecklenburg-Vorpommern', localCup: 'Kreispokal {k}', youth: 'Verbandsliga Mecklenburg-Vorpommern',
    levels: [K('Verbandsliga Mecklenburg-Vorpommern', 'Verbandsliga'), K('Landesliga {s}', 'Landesliga'), K('Landesklasse {s}', 'Landesklasse'), K('Kreisoberliga {k}', 'Kreisoberliga'), K('Kreisliga {k}', 'Kreisliga')],
    below: 'Kreisklasse',
  },
  {
    id: 'sn', name: 'Sachsen', land: 'Sachsen', cup: 'Sachsenpokal', localCup: 'Kreispokal {k}', youth: 'Sachsenliga',
    levels: [K('Sachsenliga', 'Sachsenliga'), K('Landesklasse {s}', 'Landesklasse'), K('Kreisoberliga {k}', 'Kreisoberliga'), K('Kreisliga A {k}', 'Kreisliga A'), K('Kreisliga B {k}', 'Kreisliga B')],
    below: 'Kreisklasse',
  },
  {
    id: 'st', name: 'Sachsen-Anhalt', land: 'Sachsen-Anhalt', cup: 'Landespokal Sachsen-Anhalt', localCup: 'Kreispokal {k}', youth: 'Verbandsliga Sachsen-Anhalt',
    levels: [K('Verbandsliga Sachsen-Anhalt', 'Verbandsliga'), K('Landesliga {s}', 'Landesliga'), K('Landesklasse {s}', 'Landesklasse'), K('Kreisoberliga {k}', 'Kreisoberliga'), K('Kreisliga {k}', 'Kreisliga')],
    below: 'Kreisklasse',
  },
  {
    id: 'th', name: 'Thüringen', land: 'Thüringen', cup: 'Thüringenpokal', localCup: 'Kreispokal {k}', youth: 'Thüringenliga',
    levels: [K('Thüringenliga', 'Thüringenliga'), K('Landesklasse {s}', 'Landesklasse'), K('Kreisoberliga {k}', 'Kreisoberliga'), K('Kreisliga {k}', 'Kreisliga'), K('1. Kreisklasse {k}', '1. Kreisklasse')],
    below: '2. Kreisklasse',
  },
]

/** Oberliga je Landesverband (Bayern hängt von der Hälfte ab) */
export const VERBAND_OBERLIGA: Record<string, string> = {
  bd: 'bw', sb: 'bw', wt: 'bw',
  he: 'he',
  rl: 'rps', sw: 'rps', sl: 'rps',
  mr: 'mr', nr: 'nr', wf: 'wf',
  ns: 'ns', hb: 'hb', hh: 'hh', sh: 'sh',
  be: 'nofv-nord', bb: 'nofv-nord', mv: 'nofv-nord',
  sn: 'nofv-sued', st: 'nofv-sued', th: 'nofv-sued',
}

/** Bundesländer in alphabetischer Reihenfolge */
export const LANDS: string[] = [...new Set(VERBAENDE.map((v) => v.land))].sort((a, b) => a.localeCompare(b, 'de'))

export function verbandById(id: string | undefined): VerbandDef {
  return VERBAENDE.find((v) => v.id === id) ?? VERBAENDE[0]
}

export function oberligaById(id: string | undefined): OberligaDef {
  return OBERLIGEN.find((o) => o.id === id) ?? OBERLIGEN[0]
}
