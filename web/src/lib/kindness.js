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
