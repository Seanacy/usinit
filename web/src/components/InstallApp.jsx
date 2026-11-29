import { useEffect, useState } from 'react'

// "Add Us In It to your home screen" card. Hidden once installed or dismissed.
// Android/Chrome: real Install button. iPhone: Safari can't be prompted, so it shows the steps.
let deferred = null
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); deferred = e })
}

function isInstalled() {
  try { return window.matchMedia('(display-mode: standalone)').matches || window.navigator.standalone === true } catch { return false }
}

export default function InstallApp({ className = '' }) {
  const [hidden, setHidden] = useState(() => {
    if (isInstalled()) return true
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
      <p className="font-extrabold">Put Us In It on your home screen</p>
      <p className="muted text-sm">Check your money in one tap, like an app. No App Store needed.</p>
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
      <button className="muted text-xs underline" onClick={hide}>Don't show this again</button>
    </div>
  )
}
