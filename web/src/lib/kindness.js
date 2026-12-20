import { SITE_URL, IS_FINAL_DOMAIN } from './supabase'

// Fonts a Host can pick. Index is saved in the database, so never reorder this list.
export const FONTS = [
  { name: 'Bold', family: "'Montserrat', sans-serif", weight: 800, scale: 1 },
  { name: 'Clean', family: "'Inter', Arial, sans-serif", weight: 600, scale: 1 },
  { name: 'Friendly', family: "'Nunito', sans-serif", weight: 800, scale: 1 },
  { name: 'Handwritten', family: "'Caveat', cursive", weight: 700, scale: 1.25 },
  { name: 'Classic', family: "'Playfair Display', serif", weight: 700, scale: 1 },
  { name: 'Tall', family: "'Bebas Neue', sans-serif", weight: 400, scale: 1.3 },
]
export const fontCss = (i, px) => {
  const f = FONTS[i] || FONTS[0]
  return { fontFamily: f.family, fontWeight: f.weight, fontSize: `${Math.round(px * f.scale)}px` }
}

let loaded = false
export function loadKindnessFonts() {
  if (loaded || typeof document === 'undefined') return
  loaded = true
  const l = document.createElement('link')
  l.rel = 'stylesheet'
  l.href = 'https://fonts.googleapis.com/css2?family=Bebas+Neue&family=Caveat:wght@700&family=Inter:wght@600&family=Montserrat:wght@800&family=Nunito:wght@800&family=Playfair+Display:wght@700&display=swap'
  document.head.appendChild(l)
}

// Same lists the database accepts. Change both together.
export const PAGE_COLORS = [['#FFFFFF', 'White'], ['#FF6A00', 'Orange'], ['#FFD43B', 'Yellow'], ['#74C0FC', 'Light blue'], ['#69DB7C', 'Green'], ['#FF8CC6', 'Pink']]
export const CARD_COLORS = [['#111111', 'Black'], ['#444444', 'Dark gray'], ['#E85D04', 'Orange'], ['#C92A2A', 'Red'], ['#1B2A5C', 'Navy'], ['#1864AB', 'Blue'], ['#2B8A3E', 'Green'], ['#6741D9', 'Purple'], ['#6F4E37', 'Brown'], ['#C2255C', 'Dark pink']]
export const QR_COLORS = [['#111111', 'Black'], ['#C2410C', 'Dark orange'], ['#1B2A5C', 'Navy'], ['#1F6B33', 'Dark green'], ['#A61E1E', 'Dark red']]
export const QR_SIZES = [['s', 'Small'], ['m', 'Medium'], ['l', 'Large']]

export const DEFAULT_MESSAGE = 'Hope your day gets a little kinder.'
export const DEFAULT_CARD_TEXT = 'One good deed today?'

// Same address as the printed codes, so the QR on screen matches the paper.
export const KIND_BASE = IS_FINAL_DOMAIN ? 'https://usinit.com' : SITE_URL
export const kindUrl = (code) => `${KIND_BASE}/k/${code}`

// Phone photos are big. Shrink to a width that loads fast for people scanning.
export async function shrinkPhoto(file, max = 1400) {
  try {
    const bmp = await createImageBitmap(file)
    const k = Math.min(1, max / Math.max(bmp.width, bmp.height))
    const c = document.createElement('canvas')
    c.width = Math.round(bmp.width * k); c.height = Math.round(bmp.height * k)
    c.getContext('2d').drawImage(bmp, 0, 0, c.width, c.height)
    const blob = await new Promise((r) => c.toBlob(r, 'image/jpeg', 0.85))
    if (!blob) return file
    return new File([blob], 'photo.jpg', { type: 'image/jpeg' })
  } catch { return file }
}

// ---- Links inside a Host message ----
// links = [{ t: 'Book', u: 'https://...' }]. The first time the words t show up in the message, they become the link.
const esc = (x) => x.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export function messageParts(message, links) {
  const found = []
  for (const l of Array.isArray(links) ? links : []) {
    const t = String(l?.t || '').trim()
    if (!t || !isSafeLink(l?.u)) continue
    const m = new RegExp(esc(t), 'i').exec(message)
    if (!m) continue
    const a = m.index, b = a + m[0].length
    if (found.some((f) => a < f.b && b > f.a)) continue
    found.push({ a, b, href: l.u })
  }
  found.sort((x, y) => x.a - y.a)
  const out = []
  let at = 0
  for (const f of found) {
    if (f.a > at) out.push({ text: message.slice(at, f.a) })
    out.push({ text: message.slice(f.a, f.b), href: f.href })
    at = f.b
  }
  if (at < message.length) out.push({ text: message.slice(at) })
  return out.length ? out : [{ text: message }]
}
// Same rule the database uses: https web addresses, phone numbers, email addresses.
export const isSafeLink = (u) => typeof u === 'string' && u.length <= 300 && /^(https:\/\/[^\s<>"]+|tel:\+?[0-9][0-9 ().-]{5,19}|mailto:[^\s<>"@]+@[^\s<>"@]+)$/.test(u)
// Turns what a Host types into a safe address. Returns '' if it can't.
export function cleanLink(raw) {
  let v = String(raw || '').trim()
  if (!v) return ''
  if (/^tel:/i.test(v) || /^mailto:/i.test(v)) return isSafeLink(v) ? v : ''
  if (/^[+()\d][\d\s().+-]{5,}$/.test(v)) v = 'tel:' + v.replace(/[^\d+]/g, '')
  else if (/^[^\s@/]+@[^\s@/]+\.[^\s@/]+$/.test(v)) v = 'mailto:' + v
  else {
    v = v.replace(/^http:\/\//i, '')
    if (!/^https:\/\//i.test(v)) v = 'https://' + v.replace(/^\/+/, '')
    if (!/^https:\/\/[^\s/]+\.[^\s/]+/i.test(v)) return ''
  }
  return isSafeLink(v) ? v : ''
}

// Words found in the message become links inside it. Anything else shows as a button under the message.
export function splitLinks(message, links) {
  const parts = messageParts(message, links)
  const used = new Set(parts.filter((x) => x.href).map((x) => x.href + '|' + x.text.toLowerCase()))
  const buttons = []
  for (const l of Array.isArray(links) ? links : []) {
    const t = String(l?.t || '').trim()
    if (!t || !isSafeLink(l?.u)) continue
    if (used.has(l.u + '|' + t.toLowerCase())) continue
    buttons.push({ text: t, href: l.u })
  }
  return { parts, buttons }
}
