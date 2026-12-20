import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import QRCode from 'qrcode'
import { DEFAULT_MESSAGE, fontCss, kindUrl, loadKindnessFonts, splitLinks } from '../lib/kindness'

// What a person sees after scanning: business name, the Host's quoted message, who said it,
// and an optional photo behind it that is faded so the message stays the focus.
// d = { business, message, said_by, photo, fade, biz_font, msg_font, by_font, biz_color, hidden }
export function KindnessMessage({ d, preview = false, compact = false }) {
  useEffect(() => { loadKindnessFonts() }, [])
  // When Us In It hides a page, everything the Host wrote is replaced by the default message.
  const hidden = !!d.hidden
  const business = hidden ? '' : d.business
  const message = hidden ? DEFAULT_MESSAGE : (d.message || DEFAULT_MESSAGE)
  const by = hidden ? '' : d.said_by
  const photo = hidden ? null : d.photo
  const k = compact ? 0.6 : preview ? 0.75 : 1
  const { parts, buttons } = hidden ? { parts: [{ text: message }], buttons: [] } : splitLinks(message, d.links)
  const accent = d.biz_color || '#FF6A00'
  return (
    <div className={`relative overflow-hidden bg-black text-white ${compact ? 'h-[270px] rounded-3xl' : preview ? 'h-[380px] rounded-3xl' : 'min-h-[100dvh]'}`}>
      {photo && <img src={photo} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      {photo && <div className="absolute inset-0 bg-black" style={{ opacity: (d.fade ?? 70) / 100 }} />}
      <p className="absolute left-5 top-5 text-sm font-bold text-orange">Us In It</p>
      <div className="absolute inset-x-6 top-1/2 -translate-y-1/2 break-words">
        {business && <p className="mb-4 leading-tight" style={{ ...fontCss(d.biz_font ?? 0, 32 * k), color: d.biz_color || '#FF6A00' }}>{business}</p>}
        <p className="leading-snug text-white" style={fontCss(d.msg_font ?? 1, 26 * k)}>{'\u201C'}{parts.map((x, i) => x.href
          ? (preview
            ? <span key={i} className="underline decoration-2 underline-offset-4" style={{ color: d.biz_color || '#FF6A00' }}>{x.text}</span>
            : <a key={i} href={x.href} target="_blank" rel="noopener noreferrer nofollow" className="underline decoration-2 underline-offset-4" style={{ color: d.biz_color || '#FF6A00' }}>{x.text}</a>)
          : <span key={i}>{x.text}</span>)}{'\u201D'}</p>
        {by && <p className="mt-4 leading-snug text-neutral-300" style={fontCss(d.by_font ?? 1, 17 * k)}>{by}</p>}
        {buttons.length > 0 && (
          <div className="mt-6 flex flex-wrap gap-3">
            {buttons.map((b, i) => preview
              ? <span key={i} className="rounded-full px-5 py-2 font-bold text-black" style={{ background: accent, fontSize: `${Math.round(17 * k)}px` }}>{b.text}</span>
              : <a key={i} href={b.href} target="_blank" rel="noopener noreferrer nofollow" className="rounded-full px-6 py-3 text-lg font-bold text-black" style={{ background: accent }}>{b.text}</a>)}
          </div>
        )}
      </div>
      {preview
        ? <span className="absolute bottom-4 left-5 text-xs text-neutral-400">Host sign in</span>
        : <Link to="/host" className="absolute bottom-2 left-3 p-2 text-xs text-neutral-400">Host sign in</Link>}
    </div>
  )
}


// Us In It's own message. Shown first on every other scan; the viewer swipes left for the Host's message.
export function KindnessHouse({ h }) {
  useEffect(() => { loadKindnessFonts() }, [])
  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-black text-white">
      <p className="absolute left-5 top-5 text-sm font-bold text-orange">Us In It</p>
      <div className="absolute inset-x-6 top-1/2 -translate-y-1/2 break-words">
        <p className="leading-snug text-white" style={fontCss(1, 26)}>{'\u201C'}{h.message}{'\u201D'}</p>
        {h.said_by && <p className="mt-4 leading-snug text-neutral-300" style={fontCss(1, 17)}>{h.said_by}</p>}
      </div>
      <Link to="/host" className="absolute bottom-2 left-3 p-2 text-xs text-neutral-400">Host sign in</Link>
    </div>
  )
}

// The printed card: sentence, QR code, "Scan.", usinit.com. Words "Scan." and usinit.com are locked.
// d = { card_text, card_font, card_color, scan_font, scan_color, url_color, qr_color }
const SCREEN = { s: { w: 240, qr: 120, k: 0.8 }, m: { w: 300, qr: 170, k: 1 }, l: { w: 340, qr: 230, k: 1.15 } }
const PRINT = { s: { w: 3.2, qr: 1.9, k: 1.05 }, m: { w: 4.4, qr: 2.9, k: 1.45 }, l: { w: 6, qr: 4.1, k: 2 } }
export function KindnessCard({ d, code, size = 'm', inches = false, footer }) {
  useEffect(() => { loadKindnessFonts() }, [])
  const [qr, setQr] = useState(null)
  useEffect(() => {
    let live = true
    QRCode.toDataURL(kindUrl(code), { width: 1000, margin: 1, errorCorrectionLevel: 'M', color: { dark: d.qr_color || '#111111', light: '#ffffff' } })
      .then((u) => { if (live) setQr(u) })
    return () => { live = false }
  }, [code, d.qr_color])
  const t = (inches ? PRINT : SCREEN)[size] || SCREEN.m
  const unit = inches ? 'in' : 'px'
  return (
    <div className="mx-auto bg-white text-center" style={{ width: `${t.w}${unit}`, border: '4px solid #111', borderRadius: 20, padding: `${14 * t.k}px ${12 * t.k}px`, breakInside: 'avoid' }}>
      <p className="break-words leading-tight" style={{ ...fontCss(d.card_font ?? 0, 26 * t.k), color: d.card_color || '#111111' }}>{d.card_text || '\u00A0'}</p>
      {qr ? <img src={qr} alt="Your QR code" className="mx-auto my-3" style={{ width: `${t.qr}${unit}` }} /> : <div className="mx-auto my-3" style={{ width: `${t.qr}${unit}`, height: `${t.qr}${unit}` }} />}
      <p className="leading-none" style={{ ...fontCss(d.scan_font ?? 0, 34 * t.k), color: d.scan_color || '#E85D04' }}>Scan.</p>
      <p className="mt-2" style={{ fontFamily: "'Inter', Arial, sans-serif", fontWeight: 600, fontSize: `${Math.round(15 * t.k)}px`, color: d.url_color || '#444444' }}>usinit.com</p>
      {footer && <p className="mt-1 text-neutral-500" style={{ fontSize: `${Math.max(9, Math.round(11 * t.k))}px` }}>{footer}</p>}
    </div>
  )
}

export function Swatches({ list, value, onPick, label }) {
  return (
    <div className="flex flex-wrap gap-2" role="group" aria-label={label}>
      {list.map(([c, n]) => (
        <button key={c} type="button" aria-label={`${label}: ${n}`} title={n} aria-pressed={value === c} onClick={() => onPick(c)}
          className={`h-9 w-9 rounded-full border border-neutral-400 ${value === c ? 'ring-2 ring-orange ring-offset-2 dark:ring-offset-neutral-900' : ''}`} style={{ background: c }} />
      ))}
    </div>
  )
}
