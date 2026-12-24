import { useEffect, type CSSProperties } from 'react'
import { accentOf, inkOn } from './components/color'
import { Layout } from './components/Layout'
import { ClubSelect } from './screens/ClubSelect'
import { Dashboard } from './screens/Dashboard'
import { Finance } from './screens/Finance'
import { League } from './screens/League'
import { Market } from './screens/Market'
import { Menu } from './screens/Menu'
import { LiveMatch } from './screens/LiveMatch'
import { SeasonEnd } from './screens/SeasonEnd'
import { Squad } from './screens/Squad'
import { StartScreen } from './screens/StartScreen'
import { Tactics } from './screens/Tactics'
import { Youth } from './screens/Youth'
import { Club } from './screens/Club'
import { Grounds } from './screens/Grounds'
import { Stats } from './screens/Stats'
import { Museum } from './screens/Museum'
import { CoachProfile } from './screens/Coach'
import { SCREENS, useGame, type Screen } from './store/game'
import { PrivateScreen } from './screens/Private'
import { SecondScreen } from './screens/Second'
import { ScenariosScreen } from './screens/Scenarios'
import { ChronicleScreen } from './screens/Chronicle'

const NEEDS_GAME: Screen[] = ['uebersicht', 'kader', 'taktik', 'spiel', 'liga', 'markt', 'finanzen', 'saisonende', 'menue', 'jugend', 'verein', 'statistik', 'museum', 'gelaende', 'trainer', 'privat', 'u23', 'chronik']

function readHash(): Screen | null {
  const h = location.hash.replace('#', '') as Screen
  return SCREENS.includes(h) ? h : null
}

export default function App() {
  const screen = useGame((s) => s.screen)
  const game = useGame((s) => s.game)
  const setup = useGame((s) => s.setup)
  const live = useGame((s) => s.live)
  const go = useGame((s) => s.go)

  // Bildschirm <-> URL-Hash, damit "Zurück" auf dem Handy funktioniert
  useEffect(() => {
    const initial = readHash()
    if (initial) go(initial)
    const onHash = () => {
      const h = readHash()
      if (h && h !== useGame.getState().screen) go(h)
    }
    addEventListener('hashchange', onHash)
    return () => removeEventListener('hashchange', onHash)
  }, [go])

  useEffect(() => {
    if (location.hash.replace('#', '') !== screen) {
      try {
        history.pushState(null, '', `#${screen}`)
      } catch {
        location.hash = screen
      }
    }
    window.scrollTo(0, 0)
  }, [screen])

  const team = game?.teams.find((t) => t.id === game.userTeamId)
  const accent = team ? accentOf(team) : '#e7c63f'
  const style = { '--club': accent, '--club-ink': inkOn(accent) } as CSSProperties

  let effective: Screen = screen
  if (NEEDS_GAME.includes(screen) && !game) effective = 'start'
  if (screen === 'auswahl' && !setup) effective = game ? 'uebersicht' : 'start'
  if (effective === 'spiel' && !live) effective = 'uebersicht'

  return (
    <div style={style} className="min-h-full">
      {effective === 'start' && <StartScreen />}
      {effective === 'auswahl' && <ClubSelect />}
      {effective === 'szenarien' && <ScenariosScreen />}
      {effective === 'spiel' && <LiveMatch />}
      {NEEDS_GAME.includes(effective) && effective !== 'spiel' && (
        <Layout>
          {effective === 'uebersicht' && <Dashboard />}
          {effective === 'liga' && <League />}
          {effective === 'saisonende' && <SeasonEnd />}
          {effective === 'kader' && <Squad />}
          {effective === 'taktik' && <Tactics />}
          {effective === 'markt' && <Market />}
          {effective === 'finanzen' && <Finance />}
          {effective === 'menue' && <Menu />}
          {effective === 'jugend' && <Youth />}
          {effective === 'verein' && <Club />}
          {effective === 'gelaende' && <Grounds />}
          {effective === 'statistik' && <Stats />}
          {effective === 'museum' && <Museum />}
          {effective === 'trainer' && <CoachProfile />}
          {effective === 'privat' && <PrivateScreen />}
          {effective === 'u23' && <SecondScreen />}
          {effective === 'chronik' && <ChronicleScreen />}
        </Layout>
      )}
    </div>
  )
}
