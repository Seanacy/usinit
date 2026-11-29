import { Link } from 'react-router-dom'
import { useEffect, useState } from 'react'

// "Add Us In It to your home screen" card. Hidden once installed or dismissed.
// Android/Chrome: real Install button. iPhone: Safari can't be prompted, so it shows the steps.
let deferred = null
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e })
}

export function isInstalled() {
  try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true } catch { return false }
}

export default function InstallApp({ className = '', title = 'Put Us In It on your home screen', text = 'Open Us In It in one tap, like an app. No App Store needed.', force = false }) {
  const [hidden, setHidden] = useState(() => {
    if (isInstalled()) return true
    if (force) return false
    try { return localStorage.getItem('usinit_install_hide') === '1' } catch { return false }
  })
  const [canPrompt, setCanPrompt] = useState(!!deferred)
  const ua = typeof navigator !== 'undefined' ? navigator.userAgent : ''
  const iphone = /iPhone|iPad|iPod/i.test(ua)
  const notSafari = iphone && /CriOS|FxiOS|EdgiOS|GSA|Instagram|FBAN|FBAV/i.test(ua)

  useEffect(() => {
    const on = (e) => { e.preventDefault(); deferred = e; setCanPrompt(true) }
    const done = () => setHidden(true)
    window.addEventListener('beforeinstallprompt', on)
    window.addEventListener('appinstalled', done)
    return () => { window.removeEventListener('beforeinstallprompt', on); window.removeEventListener('appinstalled', done) }
  }, [])

  if (hidden) return null
  const hide = () => { try { localStorage.setItem('usinit_install_hide', '1') } catch { /* ignore */ } setHidden(true) }
  const install = async () => { if (!deferred) return; deferred.prompt(); try { await deferred.userChoice } catch { /* ignore */ } deferred = null; setCanPrompt(false) }

  return (
    <div className={`card space-y-2 ${className}`}>
      <p className="font-extrabold">{title}</p>
      <p className="muted text-sm">{text}</p>
      {canPrompt ? (
        <button className="btn-orange w-full" onClick={install}>Add to home screen</button>
      ) : iphone ? (
        notSafari ? (
          <p className="text-sm">Open <b>usinit.com</b> in <b>Safari</b> first. Then tap the Share button and <b>Add to Home Screen</b>.</p>
        ) : (
          <ol className="list-decimal space-y-1 pl-5 text-sm">
            <li>Tap the <b>Share</b> button (the square with the arrow up) at the bottom of Safari.</li>
            <li>Scroll down and tap <b>Add to Home Screen</b>.</li>
            <li>Tap <b>Add</b>.</li>
          </ol>
        )
      ) : (
        <ol className="list-decimal space-y-1 pl-5 text-sm">
          <li>Tap the <b>⋮</b> menu in the top corner of your browser.</li>
          <li>Tap <b>Add to Home screen</b> or <b>Install app</b>.</li>
        </ol>
      )}
      {!force && <button className="muted text-xs underline" onClick={hide}>Don't show this again</button>}
    </div>
  )
}

// Thin bar at the very top of every page (except scan and checkout pages, so givers aren't distracted).
export function AppBar({ path = '' }) {
  const [hidden, setHidden] = useState(() => {
    if (isInstalled()) return true
    try { return localStorage.getItem('usinit_appbar_hide') === '1' } catch { return false }
  })
  if (hidden || /^\/(s|g|d)\//.test(path) || path === '/give' || path === '/app') return null
  const hide = () => { try { localStorage.setItem('usinit_appbar_hide', '1') } catch { /* ignore */ } setHidden(true) }
  return (
    <div className="no-print flex items-center justify-center gap-3 bg-orange px-4 py-2 text-sm font-bold text-ink">
      <Link to="/app" className="underline">Get the Us In It app →</Link>
      <button type="button" onClick={hide} aria-label="Close" className="rounded px-2 text-base leading-none hover:bg-black/10">×</button>
    </div>
  )
}
