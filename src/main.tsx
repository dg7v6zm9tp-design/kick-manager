import { StrictMode } from 'react'
import { createRoot } from 'react-dom/client'
import './index.css'
import App from './App'

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App />
  </StrictMode>,
)

// Service Worker nur im fertigen Build. In eingebetteten Seiten (iframe)
// ist er oft gesperrt – dann läuft das Spiel einfach ohne Offline-Modus.
if (import.meta.env.PROD) {
  try {
    if ('serviceWorker' in navigator) {
      addEventListener('load', () => {
        navigator.serviceWorker.register('./sw.js').catch(() => undefined)
      })
    }
  } catch {
    // kein Service Worker möglich
  }
}
