import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'
import { serializeSave } from './engine/save'
import { useGame, type Screen } from './store/game'

// Spielstand über ein Neuladen der Seite hinweg halten, wenn die Umgebung
// das anbietet (z. B. eingebettet als Claude-Artefakt); sonst normaler Start.
interface HotApi {
  data?: HotData
  snapshot?: (fn: () => HotData) => void
  ready?: (fn: (data: HotData) => void) => void
}
interface HotData {
  save?: string
  screen?: Screen
}

function render() {
  createRoot(document.getElementById('root')!).render(
    <StrictMode>
      <App />
    </StrictMode>,
  )
}

function start(data: HotData | undefined) {
  try {
    const store = useGame.getState()
    if (data?.save && !store.game) {
      store.importSave(data.save, null)
      if (data.screen && data.screen !== 'spiel') store.go(data.screen)
    }
  } catch {
    // ohne gesicherten Stand weiter
  }
  render()
}

let hot: HotApi | undefined
try {
  hot = (window as unknown as { claude?: { hot?: HotApi } }).claude?.hot
  hot?.snapshot?.(() => {
    const s = useGame.getState()
    return s.game && !s.slot ? { save: serializeSave(s.game), screen: s.screen } : {}
  })
} catch {
  hot = undefined
}
if (hot?.ready) hot.ready(start)
else start(hot?.data)

// Service Worker nur im fertigen Build. In eingebetteten Seiten (iframe)
// ist er oft gesperrt – dann läuft das Spiel einfach ohne Offline-Modus.
if (import.meta.env.PROD) {
  try {
    if ('serviceWorker' in navigator) {
      addEventListener('load', () => {
        try {
          navigator.serviceWorker.register('./sw.js').catch(() => undefined)
        } catch {
          // gesperrt
        }
      })
    }
  } catch {
    // kein Service Worker möglich
  }
}
