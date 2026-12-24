// Katalog für das Privatleben des Trainers. Alle Firmen und Produkte sind
// erfunden; Ähnlichkeiten mit echten Unternehmen sind nicht beabsichtigt.

export interface PropertyDef {
  id: string
  name: string
  /** kurze Beschreibung */
  text: string
  price: number
  /** Mieteinnahmen je Saison (0 = selbst genutzt) */
  rent: number
  /** Unterhalt je Saison (Nebenkosten, Instandhaltung) */
  upkeep: number
}

export const PROPERTIES: PropertyDef[] = [
  { id: 'stellplaetze', name: 'Fünf Tiefgaragenstellplätze', text: 'Klein, aber vermietet – der Einstieg ins Betongold.', price: 60_000, rent: 3_200, upkeep: 400 },
  { id: 'wohnung', name: 'Zweizimmerwohnung in der Innenstadt', text: 'Vermietet an ein junges Paar, gute Lage.', price: 190_000, rent: 7_800, upkeep: 1_600 },
  { id: 'reihenhaus', name: 'Reihenhaus am Stadtrand', text: 'Vermietet an eine Familie mit Garten.', price: 420_000, rent: 15_000, upkeep: 4_000 },
  { id: 'altbau', name: 'Altbauwohnung mit Stuck', text: 'Hohe Decken, Dielenboden, langfristig vermietet.', price: 650_000, rent: 22_000, upkeep: 6_000 },
  { id: 'ferienhaus', name: 'Ferienhaus an der Ostsee', text: 'Wird wochenweise an Urlauber vermietet.', price: 520_000, rent: 26_000, upkeep: 11_000 },
  { id: 'penthouse', name: 'Penthouse mit Dachterrasse', text: 'Selbst bewohnt – Blick über die ganze Stadt.', price: 2_200_000, rent: 0, upkeep: 22_000 },
  { id: 'chalet', name: 'Chalet in den Alpen', text: 'Im Winter vermietet, im Sommer für dich.', price: 1_600_000, rent: 45_000, upkeep: 20_000 },
  { id: 'mehrfamilienhaus', name: 'Mehrfamilienhaus mit acht Wohnungen', text: 'Solide Mieteinnahmen, viel Verwaltung.', price: 2_400_000, rent: 112_000, upkeep: 28_000 },
  { id: 'villa', name: 'Villa am See', text: 'Selbst bewohnt, mit Bootssteg und Gästehaus.', price: 3_800_000, rent: 0, upkeep: 48_000 },
  { id: 'weingut', name: 'Weingut an der Mosel', text: 'Steile Lagen, eigene Kelterei, Verkauf ab Hof.', price: 4_500_000, rent: 165_000, upkeep: 72_000 },
  { id: 'buero', name: 'Bürogebäude im Gewerbegebiet', text: 'Langfristig an mehrere Firmen vermietet.', price: 7_500_000, rent: 430_000, upkeep: 95_000 },
]

export interface StockDef {
  id: string
  name: string
  sector: string
  /** Kurs zu Spielbeginn */
  start: number
  /** erwartete Rendite je Saison */
  drift: number
  /** Schwankung je Saison */
  vol: number
  /** Dividende je Saison (Anteil des Kurses) */
  dividend: number
}

export const STOCKS: StockDef[] = [
  { id: 'index', name: 'Breiter Aktienfonds', sector: 'Fonds', start: 100, drift: 0.06, vol: 0.15, dividend: 0.015 },
  { id: 'hagedorn', name: 'Hagedorn Maschinenbau AG', sector: 'Industrie', start: 84, drift: 0.05, vol: 0.22, dividend: 0.025 },
  { id: 'lindqvist', name: 'Lindqvist Pharma AG', sector: 'Gesundheit', start: 120, drift: 0.06, vol: 0.25, dividend: 0.02 },
  { id: 'weizenfeld', name: 'Weizenfeld Lebensmittel AG', sector: 'Konsum', start: 31, drift: 0.03, vol: 0.12, dividend: 0.03 },
  { id: 'bergkamm', name: 'Bergkamm Bau AG', sector: 'Bau', start: 46, drift: 0.03, vol: 0.2, dividend: 0.035 },
  { id: 'nordwind', name: 'Nordwind Turbinen AG', sector: 'Energie', start: 38, drift: 0.07, vol: 0.35, dividend: 0.01 },
  { id: 'sonnenhang', name: 'Sonnenhang Solar AG', sector: 'Energie', start: 12, drift: 0.1, vol: 0.6, dividend: 0 },
  { id: 'ostseeblick', name: 'Ostseeblick Reederei AG', sector: 'Logistik', start: 22, drift: 0.04, vol: 0.4, dividend: 0.04 },
  { id: 'glasperle', name: 'Glasperle Optik AG', sector: 'Technologie', start: 152, drift: 0.08, vol: 0.3, dividend: 0.01 },
  { id: 'funkenflug', name: 'Funkenflug Software AG', sector: 'Technologie', start: 64, drift: 0.12, vol: 0.5, dividend: 0 },
  { id: 'eisvogel', name: 'Eisvogel Mobilität AG', sector: 'Mobilität', start: 27, drift: 0.06, vol: 0.45, dividend: 0 },
  { id: 'flankengold', name: 'Flankengold Sportartikel AG', sector: 'Konsum', start: 18, drift: 0.05, vol: 0.3, dividend: 0.02 },
]

export interface LuxuryDef {
  id: string
  name: string
  category: 'Fahrzeug' | 'Freizeit' | 'Sammlung'
  price: number
  /** Unterhalt je Saison */
  upkeep: number
  /** Wiederverkaufswert direkt nach dem Kauf (Anteil des Preises) */
  resale: number
  /** Wertänderung je Saison (Anteil) */
  drift: number
}

export const LUXURY: LuxuryDef[] = [
  { id: 'rennrad', name: 'Carbon-Rennrad', category: 'Freizeit', price: 6_000, upkeep: 200, resale: 0.7, drift: -0.1 },
  { id: 'uhr', name: 'Mechanische Taucheruhr', category: 'Sammlung', price: 9_000, upkeep: 300, resale: 0.85, drift: 0.02 },
  { id: 'kleinwagen', name: 'Elektro-Kleinwagen', category: 'Fahrzeug', price: 28_000, upkeep: 1_200, resale: 0.75, drift: -0.12 },
  { id: 'weinkeller', name: 'Weinkeller mit 1.000 Flaschen', category: 'Sammlung', price: 60_000, upkeep: 1_500, resale: 0.9, drift: 0.03 },
  { id: 'oldtimer', name: 'Oldtimer-Cabrio aus den 60ern', category: 'Fahrzeug', price: 85_000, upkeep: 3_000, resale: 0.95, drift: 0.04 },
  { id: 'gemaelde', name: 'Gemälde einer jungen Künstlerin', category: 'Sammlung', price: 120_000, upkeep: 1_000, resale: 0.9, drift: 0.05 },
  { id: 'sportwagen', name: 'Sportwagen (Zweisitzer)', category: 'Fahrzeug', price: 140_000, upkeep: 6_000, resale: 0.75, drift: -0.08 },
  { id: 'limousine', name: 'Luxuslimousine mit Chauffeur', category: 'Fahrzeug', price: 180_000, upkeep: 40_000, resale: 0.7, drift: -0.1 },
  { id: 'motorboot', name: 'Motorboot mit Liegeplatz', category: 'Freizeit', price: 220_000, upkeep: 12_000, resale: 0.7, drift: -0.06 },
  { id: 'rennpferd', name: 'Rennpferd', category: 'Freizeit', price: 300_000, upkeep: 40_000, resale: 0.6, drift: -0.05 },
  { id: 'segelyacht', name: 'Segelyacht (14 Meter)', category: 'Freizeit', price: 650_000, upkeep: 35_000, resale: 0.75, drift: -0.05 },
  { id: 'jet', name: 'Anteil an einem Privatjet', category: 'Fahrzeug', price: 1_800_000, upkeep: 150_000, resale: 0.7, drift: -0.06 },
]
