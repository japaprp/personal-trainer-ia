import { createRoot } from 'react-dom/client'
import App from './App'
import './styles.css'
import './styles-report.css'
import './styles-install.css'

createRoot(document.getElementById('root')!).render(<App />)

// Service worker: deixa o app instalado abrir sem internet.
if ('serviceWorker' in navigator && (location.protocol === 'https:' || location.hostname === 'localhost')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register(new URL('sw.js', document.baseURI).href).catch(() => undefined)
  })
}
