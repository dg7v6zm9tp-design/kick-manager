// Länder für das Auslandsscouting. Werte sind Spielannahmen, keine Statistik:
// days = Dauer einer Reise in Ligaspieltagen, cost = Kostenfaktor der Reise,
// talent = Bonus aufs Potenzial, price = Ablöse im Verhältnis zum Marktwert,
// wage = Gehaltsforderung im Verhältnis zum Marktgehalt, far = wie schwer die
// Spieler einzuschätzen sind (breitere Schätzung), adapt = Eingewöhnung (0–2).
export interface AbroadCountry {
  id: string
  name: string
  region: 'Nachbarn' | 'Europa' | 'Übersee'
  days: number
  cost: number
  talent: number
  price: number
  wage: number
  far: number
  adapt: number
  /** Stichwort für die Karte im Scouting */
  note: string
}

export const ABROAD_COUNTRIES: AbroadCountry[] = [
  { id: 'AUT', name: 'Österreich', region: 'Nachbarn', days: 2, cost: 1, talent: 2, price: 1, wage: 0.95, far: 0, adapt: 0, note: 'kurze Wege, keine Sprachbarriere' },
  { id: 'SUI', name: 'Schweiz', region: 'Nachbarn', days: 2, cost: 1.1, talent: 3, price: 1.15, wage: 1.1, far: 0, adapt: 0, note: 'gut ausgebildet, aber teuer' },
  { id: 'NED', name: 'Niederlande', region: 'Nachbarn', days: 2, cost: 1.1, talent: 5, price: 1.1, wage: 1, far: 0, adapt: 0, note: 'Talentschmieden mit Technik' },
  { id: 'DEN', name: 'Dänemark', region: 'Nachbarn', days: 2, cost: 1.1, talent: 3, price: 0.9, wage: 0.95, far: 0, adapt: 0, note: 'solide und fair bepreist' },
  { id: 'POL', name: 'Polen', region: 'Nachbarn', days: 2, cost: 0.9, talent: 2, price: 0.7, wage: 0.75, far: 1, adapt: 1, note: 'günstige Ablösen' },
  { id: 'CZE', name: 'Tschechien', region: 'Nachbarn', days: 2, cost: 0.9, talent: 2, price: 0.7, wage: 0.75, far: 1, adapt: 1, note: 'günstig, robust' },
  { id: 'BEL', name: 'Belgien', region: 'Europa', days: 3, cost: 1.2, talent: 4, price: 1, wage: 1, far: 0, adapt: 0, note: 'viele junge Talente' },
  { id: 'FRA', name: 'Frankreich', region: 'Europa', days: 3, cost: 1.4, talent: 5, price: 1.2, wage: 1.1, far: 0, adapt: 1, note: 'riesige Auswahl, hohe Preise' },
  { id: 'ESP', name: 'Spanien', region: 'Europa', days: 3, cost: 1.5, talent: 5, price: 1.25, wage: 1.15, far: 1, adapt: 1, note: 'Technik, aber teuer' },
  { id: 'POR', name: 'Portugal', region: 'Europa', days: 3, cost: 1.4, talent: 5, price: 1.1, wage: 0.95, far: 1, adapt: 1, note: 'Talente zum Weiterverkaufen' },
  { id: 'SWE', name: 'Schweden', region: 'Europa', days: 3, cost: 1.3, talent: 2, price: 0.8, wage: 0.85, far: 1, adapt: 0, note: 'Schnäppchen im Norden' },
  { id: 'NOR', name: 'Norwegen', region: 'Europa', days: 3, cost: 1.3, talent: 3, price: 0.85, wage: 0.9, far: 1, adapt: 0, note: 'kräftig und günstig' },
  { id: 'CRO', name: 'Kroatien', region: 'Europa', days: 3, cost: 1.2, talent: 4, price: 0.85, wage: 0.8, far: 1, adapt: 1, note: 'kleines Land, große Spieler' },
  { id: 'SRB', name: 'Serbien', region: 'Europa', days: 3, cost: 1.1, talent: 3, price: 0.65, wage: 0.7, far: 1, adapt: 1, note: 'Ablösen oft verhandelbar' },
  { id: 'TUR', name: 'Türkei', region: 'Europa', days: 3, cost: 1.3, talent: 2, price: 0.9, wage: 1, far: 1, adapt: 1, note: 'leidenschaftlich, gehaltsbewusst' },
  { id: 'BRA', name: 'Brasilien', region: 'Übersee', days: 5, cost: 2.6, talent: 6, price: 0.9, wage: 0.8, far: 3, adapt: 2, note: 'die größten Talente der Welt' },
  { id: 'MAR', name: 'Marokko', region: 'Übersee', days: 4, cost: 1.8, talent: 4, price: 0.7, wage: 0.7, far: 2, adapt: 1, note: 'aufstrebend und bezahlbar' },
  { id: 'SEN', name: 'Senegal', region: 'Übersee', days: 4, cost: 2, talent: 5, price: 0.55, wage: 0.6, far: 3, adapt: 2, note: 'Athletik, niedrige Ablösen' },
  { id: 'GHA', name: 'Ghana', region: 'Übersee', days: 4, cost: 2, talent: 5, price: 0.5, wage: 0.55, far: 3, adapt: 2, note: 'Rohdiamanten' },
  { id: 'NGA', name: 'Nigeria', region: 'Übersee', days: 4, cost: 2, talent: 5, price: 0.5, wage: 0.55, far: 3, adapt: 2, note: 'Tempo und Talent' },
  { id: 'JPN', name: 'Japan', region: 'Übersee', days: 5, cost: 2.4, talent: 3, price: 0.6, wage: 0.7, far: 2, adapt: 2, note: 'diszipliniert, günstige Ablösen' },
  { id: 'KOR', name: 'Südkorea', region: 'Übersee', days: 5, cost: 2.4, talent: 3, price: 0.65, wage: 0.7, far: 2, adapt: 2, note: 'fleißig und lernwillig' },
  { id: 'USA', name: 'USA', region: 'Übersee', days: 4, cost: 2.2, talent: 2, price: 0.8, wage: 0.9, far: 2, adapt: 1, note: 'Athleten aus dem College-System' },
]

const BY_ID = new Map(ABROAD_COUNTRIES.map((c) => [c.id, c]))

export function abroadCountry(id: string): AbroadCountry | undefined {
  return BY_ID.get(id)
}
