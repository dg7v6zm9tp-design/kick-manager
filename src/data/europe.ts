// Europäische Vereine für Meisterpokal, Europapokal und Konferenzpokal
// (echte Namen und Vereinsfarben, Teilnehmer der Saison 2025/26, ohne Gewähr).
// Wappen werden selbst gezeichnet, Spieler sind erfunden, die Wettbewerbsnamen
// sind bewusst eigene.
import { NAME_POOLS, type NamePool } from './names'

export type EuroTier = 1 | 2 | 3 | 0

export interface EuroClubSeed {
  name: string
  short: string
  abbr: string
  colors: [string, string]
  rating: number
  /** Länderkürzel (FIFA-Code) */
  country: string
  stadium: string
  capacity: number
  /** Startwettbewerb 2025/26: 1 Meisterpokal, 2 Europapokal, 3 Konferenzpokal, 0 nicht dabei */
  tier: EuroTier
}

// [Name, Kurzname, Kürzel, Farbe 1, Farbe 2, Stärke, Land, Stadion, Plätze]
type Row = [string, string, string, string, string, number, string, string, number]

function tier(t: EuroTier, list: Row[]): EuroClubSeed[] {
  return list.map(([name, short, abbr, c1, c2, rating, country, stadium, capacity]) => ({
    name,
    short,
    abbr,
    colors: [c1, c2],
    rating,
    country,
    stadium,
    capacity,
    tier: t,
  }))
}

export const EURO_CLUBS: EuroClubSeed[] = [
  ...tier(1, [
    ['Real Madrid', 'Real Madrid', 'RMA', '#ffffff', '#febe10', 87, 'ESP', 'Estadio Santiago Bernabéu', 83186],
    ['FC Barcelona', 'Barcelona', 'BAR', '#a50044', '#004d98', 86, 'ESP', 'Camp Nou', 62000],
    ['Atlético Madrid', 'Atlético', 'ATM', '#cb3524', '#ffffff', 82, 'ESP', 'Estadio Metropolitano', 70460],
    ['Athletic Club', 'Bilbao', 'ATH', '#ee2523', '#ffffff', 79, 'ESP', 'San Mamés', 53289],
    ['FC Villarreal', 'Villarreal', 'VLR', '#ffe667', '#005187', 78, 'ESP', 'Estadio de la Cerámica', 23500],
    ['FC Liverpool', 'Liverpool', 'LIV', '#c8102e', '#ffffff', 86, 'ENG', 'Anfield', 61276],
    ['FC Arsenal', 'Arsenal', 'ARS', '#ef0107', '#ffffff', 86, 'ENG', 'Emirates Stadium', 60704],
    ['Manchester City', 'Man City', 'MCI', '#6cabdd', '#1c2c5b', 85, 'ENG', 'Etihad Stadium', 53400],
    ['FC Chelsea', 'Chelsea', 'CHE', '#034694', '#ffffff', 84, 'ENG', 'Stamford Bridge', 40343],
    ['Tottenham Hotspur', 'Tottenham', 'TOT', '#ffffff', '#132257', 80, 'ENG', 'Tottenham Hotspur Stadium', 62850],
    ['Newcastle United', 'Newcastle', 'NEW', '#241f20', '#ffffff', 81, 'ENG', "St James' Park", 52305],
    ['Inter Mailand', 'Inter', 'INT', '#010e80', '#000000', 84, 'ITA', 'Giuseppe Meazza', 75817],
    ['SSC Neapel', 'Neapel', 'NAP', '#12a0d7', '#ffffff', 82, 'ITA', 'Stadio Diego Armando Maradona', 54726],
    ['Juventus Turin', 'Juventus', 'JUV', '#000000', '#ffffff', 81, 'ITA', 'Juventus Stadium', 41507],
    ['Atalanta Bergamo', 'Atalanta', 'ATA', '#1e71b8', '#000000', 79, 'ITA', 'Stadio di Bergamo', 24950],
    ['Paris Saint-Germain', 'Paris SG', 'PSG', '#004170', '#da291c', 87, 'FRA', 'Parc des Princes', 47929],
    ['Olympique Marseille', 'Marseille', 'OMA', '#2faee0', '#ffffff', 78, 'FRA', 'Stade Vélodrome', 67394],
    ['AS Monaco', 'Monaco', 'MON', '#e7192c', '#ffffff', 77, 'FRA', 'Stade Louis II', 16360],
    ['PSV Eindhoven', 'Eindhoven', 'PSV', '#ed1c24', '#ffffff', 76, 'NED', 'Philips Stadion', 35000],
    ['Ajax Amsterdam', 'Ajax', 'AJA', '#d2122e', '#ffffff', 74, 'NED', 'Johan Cruijff ArenA', 55865],
    ['Benfica Lissabon', 'Benfica', 'BEN', '#e20e0e', '#ffffff', 78, 'POR', 'Estádio da Luz', 64642],
    ['Sporting Lissabon', 'Sporting', 'SPO', '#008057', '#ffffff', 78, 'POR', 'Estádio José Alvalade', 50095],
    ['FC Brügge', 'Brügge', 'BRU', '#0067ce', '#000000', 74, 'BEL', 'Jan-Breydel-Stadion', 29062],
    ['Union Saint-Gilloise', 'Union SG', 'USG', '#ffd700', '#003da5', 70, 'BEL', 'Stade Joseph Marien', 9400],
    ['Galatasaray Istanbul', 'Galatasaray', 'GAL', '#a90432', '#fdb912', 76, 'TUR', 'Ali-Sami-Yen-Stadion', 52223],
    ['Olympiakos Piräus', 'Olympiakos', 'OLY', '#ed1c24', '#ffffff', 72, 'GRE', 'Karaiskakis-Stadion', 32115],
    ['Slavia Prag', 'Slavia Prag', 'SLA', '#e30613', '#ffffff', 70, 'CZE', 'Eden Arena', 19370],
    ['FC Kopenhagen', 'Kopenhagen', 'KOP', '#ffffff', '#00205b', 69, 'DEN', 'Parken', 38065],
    ['FK Bodø/Glimt', 'Bodø/Glimt', 'BOD', '#ffd700', '#000000', 69, 'NOR', 'Aspmyra Stadion', 8270],
    ['Qarabağ Ağdam', 'Qarabağ', 'QAR', '#000000', '#ffffff', 66, 'AZE', 'Tofiq-Bəhramov-Stadion', 31200],
    ['FK Kairat Almaty', 'Kairat', 'KAI', '#ffd700', '#000000', 60, 'KAZ', 'Zentralstadion Almaty', 23804],
    ['Pafos FC', 'Pafos', 'PAF', '#003da5', '#ffffff', 62, 'CYP', 'Stelios-Kyriakides-Stadion', 9394],
  ]),
  ...tier(2, [
    ['Aston Villa', 'Aston Villa', 'AVL', '#670e36', '#95bfe5', 80, 'ENG', 'Villa Park', 42918],
    ['Nottingham Forest', 'Nottingham', 'NFO', '#dd0000', '#ffffff', 77, 'ENG', 'City Ground', 30404],
    ['Real Betis Sevilla', 'Betis', 'BET', '#00954c', '#ffffff', 77, 'ESP', 'Estadio Benito Villamarín', 60721],
    ['Celta Vigo', 'Celta', 'RCC', '#8ac3ee', '#ffffff', 74, 'ESP', 'Balaídos', 24870],
    ['AS Rom', 'Rom', 'ROM', '#8e1f2f', '#f0bc42', 79, 'ITA', 'Stadio Olimpico', 70634],
    ['FC Bologna', 'Bologna', 'BOL', '#1a2f48', '#a21c26', 76, 'ITA', "Stadio Renato Dall'Ara", 36462],
    ['Olympique Lyon', 'Lyon', 'LYO', '#ffffff', '#da0812', 76, 'FRA', 'Parc OL', 59186],
    ['OSC Lille', 'Lille', 'LIL', '#e01e13', '#20325f', 76, 'FRA', 'Stade Pierre-Mauroy', 50186],
    ['OGC Nizza', 'Nizza', 'NIZ', '#c8102e', '#000000', 74, 'FRA', 'Stade de Nice', 36178],
    ['FC Porto', 'Porto', 'POR', '#00428c', '#ffffff', 77, 'POR', 'Estádio do Dragão', 50033],
    ['Sporting Braga', 'Braga', 'BRA', '#e2001a', '#ffffff', 72, 'POR', 'Estádio Municipal de Braga', 30286],
    ['Feyenoord Rotterdam', 'Feyenoord', 'FEY', '#ff0000', '#ffffff', 74, 'NED', 'De Kuip', 47500],
    ['Go Ahead Eagles', 'Go Ahead', 'GAE', '#e2001a', '#ffd700', 64, 'NED', 'De Adelaarshorst', 10400],
    ['FC Utrecht', 'Utrecht', 'UTR', '#e30613', '#ffffff', 67, 'NED', 'Stadion Galgenwaard', 23750],
    ['Celtic Glasgow', 'Celtic', 'CEL', '#018749', '#ffffff', 71, 'SCO', 'Celtic Park', 60411],
    ['Glasgow Rangers', 'Rangers', 'RAN', '#1b458f', '#ffffff', 68, 'SCO', 'Ibrox Stadium', 51700],
    ['Fenerbahçe Istanbul', 'Fenerbahçe', 'FEN', '#ffed00', '#002d72', 75, 'TUR', 'Şükrü-Saracoğlu-Stadion', 47430],
    ['KRC Genk', 'Genk', 'GNK', '#0046ad', '#ffffff', 69, 'BEL', 'Stadion Genk', 23718],
    ['FC Red Bull Salzburg', 'Salzburg', 'RBS', '#ffffff', '#d6002a', 70, 'AUT', 'Stadion Salzburg', 30188],
    ['SK Sturm Graz', 'Sturm Graz', 'STU', '#000000', '#ffffff', 66, 'AUT', 'Stadion Liebenau', 16364],
    ['FC Basel', 'Basel', 'BAS', '#e30613', '#003da5', 67, 'SUI', 'St. Jakob-Park', 38512],
    ['BSC Young Boys', 'Young Boys', 'YBB', '#ffd700', '#000000', 66, 'SUI', 'Stadion Wankdorf', 31500],
    ['PAOK Thessaloniki', 'PAOK', 'PAO', '#000000', '#ffffff', 69, 'GRE', 'Toumba-Stadion', 28703],
    ['Panathinaikos Athen', 'Panathinaikos', 'PAN', '#007a3d', '#ffffff', 67, 'GRE', 'Apostolos-Nikolaidis-Stadion', 16003],
    ['FC Midtjylland', 'Midtjylland', 'MID', '#000000', '#e30613', 68, 'DEN', 'MCH Arena', 11432],
    ['SK Brann', 'Brann', 'BRN', '#e30613', '#ffffff', 63, 'NOR', 'Brann Stadion', 16750],
    ['Malmö FF', 'Malmö', 'MFF', '#89c4f4', '#ffffff', 64, 'SWE', 'Stadion Malmö', 22500],
    ['Viktoria Pilsen', 'Pilsen', 'PLZ', '#e30613', '#003da5', 66, 'CZE', 'Stadion Štruncovy sady', 11700],
    ['Dinamo Zagreb', 'Dinamo Zagreb', 'DIN', '#0033a0', '#ffffff', 66, 'CRO', 'Stadion Maksimir', 24851],
    ['Roter Stern Belgrad', 'Roter Stern', 'RSB', '#e30613', '#ffffff', 67, 'SRB', 'Rajko-Mitić-Stadion', 51755],
    ['FCSB Bukarest', 'FCSB', 'FSB', '#e30613', '#003da5', 64, 'ROU', 'Arena Națională', 55634],
    ['Ferencváros Budapest', 'Ferencváros', 'FTC', '#00843d', '#ffffff', 65, 'HUN', 'Ferencváros-Stadion', 22000],
    ['Ludogorez Rasgrad', 'Ludogorez', 'LUD', '#00843d', '#ffffff', 64, 'BUL', 'Ludogorez Arena', 10422],
    ['Maccabi Tel Aviv', 'Maccabi TA', 'MTA', '#ffd700', '#003da5', 63, 'ISR', 'Bloomfield-Stadion', 29400],
  ]),
  ...tier(3, [
    ['Crystal Palace', 'Palace', 'CRY', '#1b458f', '#c4122e', 77, 'ENG', 'Selhurst Park', 25486],
    ['AC Florenz', 'Florenz', 'FIO', '#482e92', '#ffffff', 76, 'ITA', 'Stadio Artemio Franchi', 43147],
    ['Rayo Vallecano', 'Rayo', 'RAY', '#ffffff', '#e30613', 73, 'ESP', 'Estadio de Vallecas', 14708],
    ['Racing Straßburg', 'Straßburg', 'STR', '#009fe3', '#ffffff', 74, 'FRA', 'Stade de la Meinau', 26109],
    ['AZ Alkmaar', 'Alkmaar', 'AZA', '#e30613', '#ffffff', 70, 'NED', 'Stadion Alkmaar', 19478],
    ['Schachtar Donezk', 'Schachtar', 'SHA', '#f57b20', '#000000', 68, 'UKR', 'Arena Lwiw', 34915],
    ['Sparta Prag', 'Sparta Prag', 'SPA', '#a6192e', '#ffffff', 67, 'CZE', 'Letná-Stadion', 18887],
    ['Sigma Olmütz', 'Olmütz', 'SIG', '#003da5', '#ffffff', 60, 'CZE', 'Andrův stadion', 12483],
    ['Lech Posen', 'Lech Posen', 'LPO', '#003da5', '#ffffff', 63, 'POL', 'Stadion Poznań', 42837],
    ['Legia Warschau', 'Legia', 'LEG', '#ffffff', '#00843d', 63, 'POL', 'Stadion Wojska Polskiego', 31103],
    ['Raków Częstochowa', 'Raków', 'RAK', '#e30613', '#003da5', 62, 'POL', 'Miejski Stadion Piłkarski', 5500],
    ['Jagiellonia Białystok', 'Jagiellonia', 'JAG', '#ffd700', '#e30613', 61, 'POL', 'Stadion Miejski Białystok', 22372],
    ['AEK Athen', 'AEK Athen', 'AEK', '#ffd700', '#000000', 68, 'GRE', 'Agia-Sophia-Stadion', 32500],
    ['AEK Larnaka', 'Larnaka', 'LAR', '#008751', '#ffd700', 60, 'CYP', 'AEK Arena', 7400],
    ['Omonia Nikosia', 'Omonia', 'OMO', '#00843d', '#ffffff', 60, 'CYP', 'GSP-Stadion', 22859],
    ['SK Rapid Wien', 'Rapid Wien', 'RAP', '#00843d', '#ffffff', 64, 'AUT', 'Weststadion', 28345],
    ['FC Lausanne-Sport', 'Lausanne', 'LAU', '#003da5', '#ffffff', 60, 'SUI', 'Stade de la Tuilière', 12544],
    ['Samsunspor', 'Samsunspor', 'SAM', '#e30613', '#ffffff', 64, 'TUR', 'Samsun-Stadion', 33919],
    ['NK Celje', 'Celje', 'CLJ', '#ffd700', '#003da5', 57, 'SVN', 'Stadion Celje', 13059],
    ['HNK Rijeka', 'Rijeka', 'RIJ', '#ffffff', '#003da5', 61, 'CRO', 'Stadion Rujevica', 8279],
    ['Ħamrun Spartans', 'Ħamrun', 'HSP', '#e30613', '#000000', 52, 'MLT', 'Nationalstadion Ta’ Qali', 16997],
    ['KuPS Kuopio', 'KuPS', 'KUP', '#ffd700', '#000000', 54, 'FIN', 'Stadion Kuopio', 5000],
    ['KF Shkëndija', 'Shkëndija', 'SHK', '#e30613', '#000000', 52, 'MKD', 'Stadion Tetovo', 15000],
    ['Breiðablik', 'Breiðablik', 'BRE', '#00843d', '#ffffff', 52, 'ISL', 'Kópavogsvöllur', 3009],
    ['Shamrock Rovers', 'Shamrock', 'SHR', '#00843d', '#ffffff', 54, 'IRL', 'Tallaght Stadium', 10000],
    ['Shelbourne FC', 'Shelbourne', 'SHE', '#e30613', '#ffffff', 52, 'IRL', 'Tolka Park', 5700],
    ['FC Aberdeen', 'Aberdeen', 'ABE', '#e30613', '#ffffff', 60, 'SCO', 'Pittodrie', 20866],
    ['BK Häcken', 'Häcken', 'HAC', '#ffd700', '#000000', 58, 'SWE', 'Stadion Hisingen', 6316],
    ['FC Drita', 'Drita', 'DRI', '#00843d', '#ffffff', 52, 'KOS', 'Stadion Fadil Vokrri', 13500],
    ['Lincoln Red Imps', 'Lincoln', 'LRI', '#e30613', '#ffffff', 48, 'GIB', 'Victoria Stadium', 5000],
    ['FC Noah', 'Noah', 'NOA', '#0a2a66', '#ffffff', 53, 'ARM', 'Republikanisches Stadion', 14403],
    ['Zrinjski Mostar', 'Zrinjski', 'ZRI', '#e30613', '#ffffff', 55, 'BIH', 'Stadion pod Bijelim Brijegom', 9000],
    ['Slovan Bratislava', 'Slovan', 'SLO', '#89c4f4', '#ffffff', 59, 'SVK', 'Tehelné pole', 22500],
    ['Universitatea Craiova', 'Craiova', 'UCR', '#003da5', '#ffffff', 60, 'ROU', 'Stadionul Ion Oblemenco', 30983],
    ['Dynamo Kiew', 'Dynamo Kiew', 'DYN', '#ffffff', '#003da5', 64, 'UKR', 'Walerij-Lobanowskyj-Stadion', 16873],
  ]),
  // 2025/26 nicht in der Ligaphase, später möglich
  ...tier(0, [
    ['AC Mailand', 'Milan', 'MIL', '#fb090b', '#000000', 80, 'ITA', 'Giuseppe Meazza', 75817],
    ['Manchester United', 'Man United', 'MUN', '#da291c', '#ffffff', 79, 'ENG', 'Old Trafford', 74310],
    ['Real Sociedad', 'Sociedad', 'RSO', '#0067b1', '#ffffff', 74, 'ESP', 'Estadio de Anoeta', 39500],
    ['FC Sevilla', 'Sevilla', 'SEV', '#ffffff', '#d4021d', 73, 'ESP', 'Estadio Ramón Sánchez-Pizjuán', 43883],
    ['Lazio Rom', 'Lazio', 'LAZ', '#87d8f7', '#ffffff', 76, 'ITA', 'Stadio Olimpico', 70634],
    ['RC Lens', 'Lens', 'LEN', '#ffd700', '#e30613', 74, 'FRA', 'Stade Bollaert-Delelis', 38223],
    ['Stade Rennes', 'Rennes', 'REN', '#e30613', '#000000', 73, 'FRA', 'Roazhon Park', 29778],
    ['Beşiktaş Istanbul', 'Beşiktaş', 'BJK', '#000000', '#ffffff', 73, 'TUR', 'Beşiktaş-Stadion', 42445],
    ['RSC Anderlecht', 'Anderlecht', 'AND', '#5c2d91', '#ffffff', 68, 'BEL', 'Constant-Vanden-Stock-Stadion', 22500],
    ['FC Twente', 'Twente', 'TWE', '#e30613', '#ffffff', 68, 'NED', 'Stadion Enschede', 30205],
    ['Trabzonspor', 'Trabzonspor', 'TRA', '#7b1e3c', '#6ec1e4', 70, 'TUR', 'Şenol-Güneş-Stadion', 40782],
  ]),
]

/** Deutsche Teilnehmer 2025/26 (Kurznamen aus der Bundesliga) */
export const GERMAN_2025: Record<1 | 2 | 3, string[]> = {
  1: ['Bayern', 'Leverkusen', 'Frankfurt', 'Dortmund'],
  2: ['Freiburg', 'Stuttgart'],
  3: ['Mainz'],
}

export const COUNTRY_NAMES: Record<string, string> = {
  ENG: 'England',
  ESP: 'Spanien',
  ITA: 'Italien',
  FRA: 'Frankreich',
  POR: 'Portugal',
  NED: 'Niederlande',
  BEL: 'Belgien',
  TUR: 'Türkei',
  SCO: 'Schottland',
  GRE: 'Griechenland',
  CZE: 'Tschechien',
  DEN: 'Dänemark',
  NOR: 'Norwegen',
  AZE: 'Aserbaidschan',
  KAZ: 'Kasachstan',
  CYP: 'Zypern',
  AUT: 'Österreich',
  SUI: 'Schweiz',
  CRO: 'Kroatien',
  SRB: 'Serbien',
  ROU: 'Rumänien',
  HUN: 'Ungarn',
  SWE: 'Schweden',
  POL: 'Polen',
  UKR: 'Ukraine',
  BUL: 'Bulgarien',
  ISR: 'Israel',
  SVN: 'Slowenien',
  KOS: 'Kosovo',
  IRL: 'Irland',
  ISL: 'Island',
  GIB: 'Gibraltar',
  MLT: 'Malta',
  FIN: 'Finnland',
  MKD: 'Nordmazedonien',
  ARM: 'Armenien',
  BIH: 'Bosnien-Herzegowina',
  SVK: 'Slowakei',
  GER: 'Deutschland',
}

// Namenslisten nach Sprachraum für Länder ohne eigene Liste in names.ts.

const POOLS: Record<string, NamePool> = {
  en: {
    first: ['James', 'Oliver', 'Harry', 'Jack', 'George', 'Charlie', 'Thomas', 'Liam', 'Callum', 'Ryan', 'Connor', 'Lewis', 'Jamie', 'Aidan', 'Owen', 'Declan', 'Ethan', 'Kieran', 'Sean', 'Rory'],
    last: ['Ashworth', 'Bramley', 'Carver', 'Dunmore', 'Ellison', 'Fairley', 'Gillard', 'Hartley', 'Ingram', 'Kettering', 'Langford', 'Marston', 'Northcott', 'Pemberton', 'Radley', 'Sutcliffe', 'Thornton', 'Whitlock', 'McAllister', 'Doherty'],
  },
  es: {
    first: ['Javier', 'Sergio', 'Pablo', 'Álvaro', 'Diego', 'Adrián', 'Hugo', 'Iker', 'Marcos', 'Rubén', 'Óscar', 'Raúl', 'Unai', 'Gonzalo', 'Mario', 'Aitor', 'Íñigo', 'Nacho', 'Borja', 'Andrés'],
    last: ['Arriaga', 'Benítez', 'Cabrera', 'Domínguez', 'Escudero', 'Ferrero', 'Gallardo', 'Herrera', 'Iglesias', 'Lozano', 'Montero', 'Navarro', 'Ortega', 'Pastor', 'Quiroga', 'Robledo', 'Salinas', 'Toledo', 'Urrutia', 'Vidal'],
  },
  it: {
    first: ['Alessandro', 'Lorenzo', 'Matteo', 'Federico', 'Riccardo', 'Davide', 'Simone', 'Gianluca', 'Stefano', 'Nicolò', 'Tommaso', 'Edoardo', 'Pietro', 'Emanuele', 'Fabio', 'Andrea', 'Giacomo', 'Michele', 'Luca', 'Daniele'],
    last: ['Albertini', 'Bellucci', 'Cattaneo', 'De Santis', 'Esposti', 'Ferrandi', 'Galli', 'Lombardo', 'Marchetti', 'Negri', 'Orlandi', 'Pellegrini', 'Rinaldi', 'Sartori', 'Testa', 'Valentini', 'Zanetti', 'Barbieri', 'Caruso', 'Mancuso'],
  },
  fr: {
    first: ['Théo', 'Lucas', 'Hugo', 'Mathis', 'Antoine', 'Maxime', 'Julien', 'Bastien', 'Clément', 'Romain', 'Nathan', 'Yanis', 'Kévin', 'Florian', 'Quentin', 'Adrien', 'Rayan', 'Baptiste', 'Loïc', 'Moussa'],
    last: ['Arnaud', 'Bertin', 'Chevalier', 'Delorme', 'Fournier', 'Garnier', 'Lacroix', 'Marchand', 'Perrin', 'Renaud', 'Rousseau', 'Thibault', 'Vasseur', 'Diallo', 'Camara', 'Leclerc', 'Mercier', 'Picard', 'Boucher', 'Morel'],
  },
  pt: {
    first: ['João', 'Tiago', 'Rafael', 'Diogo', 'Gonçalo', 'Rúben', 'Nuno', 'André', 'Bruno', 'Pedro', 'Vitor', 'Fábio', 'Hélder', 'Ricardo', 'Duarte', 'Francisco', 'Rodrigo', 'Tomás', 'Leandro', 'Martim'],
    last: ['Almeida', 'Barros', 'Carvalho', 'Domingues', 'Esteves', 'Figueiredo', 'Gouveia', 'Lourenço', 'Machado', 'Nogueira', 'Pacheco', 'Quaresma', 'Rebelo', 'Sequeira', 'Teixeira', 'Valente', 'Moreira', 'Pinheiro', 'Correia', 'Fonseca'],
  },
  nl: {
    first: ['Daan', 'Sem', 'Thijs', 'Bram', 'Jesse', 'Ruben', 'Stijn', 'Lars', 'Joris', 'Wout', 'Jelle', 'Niels', 'Koen', 'Rick', 'Bas', 'Sven', 'Tygo', 'Milan', 'Jens', 'Arne'],
    last: ['van Dalen', 'de Graaf', 'Bakker', 'Visser', 'van Leeuwen', 'Mulder', 'de Wit', 'Hendriks', 'Peeters', 'Claes', 'Janssens', 'Vermeulen', 'Smits', 'van Rijn', 'Kuipers', 'Dekker', 'Brouwer', 'Maes', 'Wouters', 'Verbeek'],
  },
  tr: {
    first: ['Emre', 'Burak', 'Mert', 'Kerem', 'Arda', 'Oğuz', 'Barış', 'Cenk', 'Serkan', 'Yusuf', 'Kaan', 'Hakan', 'Ozan', 'Furkan', 'Eren', 'Tolga', 'Rauf', 'Elvin', 'Nurlan', 'Timur'],
    last: ['Aydın', 'Kaya', 'Demirci', 'Yıldız', 'Çelik', 'Şahin', 'Öztürk', 'Arslan', 'Koç', 'Kurt', 'Polat', 'Erdem', 'Aliyev', 'Mammadov', 'Hasanov', 'Abenov', 'Nurmagan', 'Toprak', 'Aksoy', 'Ergün'],
  },
  gr: {
    first: ['Giorgos', 'Dimitris', 'Kostas', 'Nikos', 'Giannis', 'Christos', 'Vasilis', 'Panagiotis', 'Stelios', 'Andreas', 'Michalis', 'Thanasis', 'Petros', 'Loukas', 'Marios', 'Savvas', 'Antonis', 'Fotis', 'Lefteris', 'Manolis'],
    last: ['Papadakis', 'Konstantinou', 'Georgiou', 'Nikolaidis', 'Christodoulou', 'Vlachos', 'Antoniou', 'Karagiannis', 'Mavridis', 'Stavrou', 'Theodorou', 'Kyriakou', 'Sotiriou', 'Pappas', 'Ioannou', 'Charalambous', 'Demetriou', 'Panayiotou', 'Michail', 'Zervas'],
  },
  sl: {
    first: ['Jakub', 'Tomáš', 'Marek', 'Ondřej', 'Kacper', 'Bartosz', 'Mateusz', 'Luka', 'Ivan', 'Marko', 'Nikola', 'Filip', 'Dominik', 'Petar', 'Stefan', 'Andriy', 'Oleksandr', 'Dmytro', 'Vuk', 'Žan'],
    last: ['Novák', 'Dvořák', 'Kowalczyk', 'Wiśniewski', 'Zieliński', 'Horvat', 'Kovačević', 'Petrović', 'Jovanović', 'Marić', 'Babić', 'Krejčí', 'Svoboda', 'Bondarenko', 'Kravchenko', 'Hristov', 'Georgiev', 'Kranjc', 'Mlinar', 'Šimić'],
  },
  nord: {
    first: ['Mads', 'Rasmus', 'Kasper', 'Magnus', 'Sander', 'Henrik', 'Emil', 'Oskar', 'Viktor', 'Anton', 'Elias', 'Jonas', 'Aron', 'Gunnar', 'Eetu', 'Joona', 'Sindre', 'Mathias', 'Isak', 'Albin'],
    last: ['Andersen', 'Lindqvist', 'Nyström', 'Halvorsen', 'Solberg', 'Christensen', 'Bergström', 'Sandberg', 'Johansen', 'Lindgren', 'Eriksson', 'Holm', 'Virtanen', 'Mäkinen', 'Sigurðsson', 'Gunnarsson', 'Dahl', 'Strand', 'Kristiansen', 'Ekdahl'],
  },
  mix: {
    first: ['Andrei', 'Bogdan', 'Ádám', 'Bence', 'Dániel', 'Eitan', 'Omer', 'Arbër', 'Ardit', 'Hovhannes', 'Narek', 'Cristian', 'Răzvan', 'Mihai', 'Lior', 'Dor', 'Milot', 'Edon', 'Tigran', 'Levente'],
    last: ['Popescu', 'Ionescu', 'Dumitru', 'Nagy', 'Szabó', 'Varga', 'Kovács', 'Cohen', 'Levi', 'Mizrahi', 'Krasniqi', 'Berisha', 'Gashi', 'Hakobyan', 'Sargsyan', 'Stan', 'Mureșan', 'Tóth', 'Peretz', 'Hoxha'],
  },
}

const LANG: Record<string, string> = {
  ENG: 'en', SCO: 'en', IRL: 'en', GIB: 'en',
  ESP: 'es',
  ITA: 'it', MLT: 'it',
  FRA: 'fr', SUI: 'fr',
  POR: 'pt',
  NED: 'nl', BEL: 'nl',
  TUR: 'tr', AZE: 'tr', KAZ: 'tr',
  GRE: 'gr', CYP: 'gr',
  CZE: 'sl', SVK: 'sl', POL: 'sl', CRO: 'sl', SRB: 'sl', SVN: 'sl', BIH: 'sl', MKD: 'sl', UKR: 'sl', BUL: 'sl',
  DEN: 'nord', NOR: 'nord', SWE: 'nord', ISL: 'nord', FIN: 'nord',
  ROU: 'mix', HUN: 'mix', ISR: 'mix', KOS: 'mix', ARM: 'mix',
}

/** Namensliste für Spieler eines Landes: eigene Liste, sonst Sprachraum (undefined = deutsch) */
export function namePool(country: string | undefined): NamePool | undefined {
  if (!country) return undefined
  if (NAME_POOLS[country]) return NAME_POOLS[country]
  const lang = LANG[country]
  return lang ? POOLS[lang] : undefined
}
