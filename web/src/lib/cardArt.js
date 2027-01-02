// Browser version of /home/claude/cardmaker/card_maker.py.
// Draws the same 5x7 in card (1500 x 2100 px, 300 dpi) front and back.
import QRCode from 'qrcode'

export const W = 1500
export const H = 2100
const ORANGE = '#F27022'
const INK = '#111111'
const CREAM = '#FFF4E6'
const BURNT = '#C2531A'

const LABELS = {
  birthday: 'HAPPY BIRTHDAY', mothers_day: "MOTHER'S DAY", christmas: 'HAPPY HOLIDAYS',
  wedding: 'CONGRATULATIONS', baby: 'WELCOME TO THE WORLD', anniversary: 'HAPPY ANNIVERSARY',
  fathers_day: "FATHER'S DAY", graduation: 'CONGRATULATIONS', thank_you: 'WITH THANKS',
  funeral: 'IN LOVING MEMORY', get_well: 'THINKING OF YOU',
}

// Second color that fades in from the bottom-right corner (about 1050 px).
const CORNER_COLOR = {
  birthday: [233, 64, 120], mothers_day: [165, 105, 200], christmas: [31, 92, 62],
  wedding: [255, 244, 230], baby: [120, 180, 230], anniversary: [150, 30, 50],
  fathers_day: [30, 58, 95], graduation: [250, 200, 70], thank_you: [30, 140, 130],
  funeral: [17, 17, 17], get_well: [120, 200, 150],
}

const font = (weight, size) => `${weight} ${size}px Poppins, Arial, sans-serif`
const smooth = (t) => t * t * (3 - 2 * t)

// Wait for Poppins so the canvas uses it (falls back to Arial if it cannot load).
export async function loadCardFonts() {
  if (!document.fonts) return
  await Promise.all([
    document.fonts.load('700 46px Poppins'),
    document.fonts.load('500 56px Poppins'),
    document.fonts.load('400 58px Poppins'),
  ]).catch(() => {})
}

function wrap(ctx, text, maxw) {
  const lines = []
  for (const para of text.split('\n')) {
    let cur = ''
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const t = (cur + ' ' + word).trim()
      if (ctx.measureText(t).width <= maxw) cur = t
      else { lines.push(cur); cur = word }
    }
    lines.push(cur)
  }
  return lines
}

function centerText(ctx, y, text, fontStr, fill, maxw = 1100, spacing = 1.35) {
  ctx.font = fontStr
  ctx.fillStyle = fill
  const size = parseInt(fontStr.match(/(\d+)px/)[1], 10)
  const lh = Math.floor(size * spacing)
  for (const ln of wrap(ctx, text, maxw)) {
    ctx.textAlign = 'center'
    ctx.textBaseline = 'top'
    ctx.fillText(ln, W / 2, y)
    y += lh
  }
  return y
}

function trackedText(ctx, y, text, fontStr, fill, track = 10) {
  ctx.font = fontStr
  ctx.fillStyle = fill
  ctx.textAlign = 'left'
  ctx.textBaseline = 'top'
  const widths = [...text].map((c) => ctx.measureText(c).width)
  const total = widths.reduce((a, b) => a + b + track, 0) - track
  let x = (W - total) / 2
  ;[...text].forEach((c, i) => { ctx.fillText(c, x, y); x += widths[i] + track })
}

function heart(ctx, cx, cy, size, fill) {
  ctx.beginPath()
  for (let i = 0; i <= 360; i++) {
    const t = (i * Math.PI) / 180
    const x = 16 * Math.sin(t) ** 3
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t)
    const px = cx + x * size
    const py = cy - y * size
    if (i === 0) ctx.moveTo(px, py); else ctx.lineTo(px, py)
  }
  ctx.closePath()
  ctx.fillStyle = fill
  ctx.fill()
}

function paintCorner(ctx, rgb) {
  // Fill the bottom-right with a soft fade, like corner_fade() in Python.
  const radius = 1050
  const grad = ctx.createRadialGradient(W, H, 0, W, H, radius)
  for (let i = 0; i <= 10; i++) {
    const t = i / 10
    const a = 1 - smooth(t) // 1 at the corner, 0 at the edge of the radius
    grad.addColorStop(t, `rgba(${rgb[0]}, ${rgb[1]}, ${rgb[2]}, ${a})`)
  }
  ctx.fillStyle = grad
  ctx.fillRect(0, 0, W, H)
}

function drawQr(ctx, url, x, y, px) {
  const qr = QRCode.create(url, { errorCorrectionLevel: 'M' })
  const n = qr.modules.size
  const cell = Math.floor(px / n)
  const size = cell * n
  const ox = x + Math.floor((px - size) / 2)
  ctx.fillStyle = 'white'
  ctx.fillRect(ox, y, size, size)
  ctx.fillStyle = INK
  for (let r = 0; r < n; r++) {
    for (let c = 0; c < n; c++) {
      if (qr.modules.get(r, c)) ctx.fillRect(ox + c * cell, y + r * cell, cell, cell)
    }
  }
  return size
}

// Returns { front, back } as PNG data URLs. Same layout as make_card() in Python.
export function makeCard({ occasion, honoree, message, fromName, qrUrl, wording = 'good energy' }) {
  const label = LABELS[occasion] || 'IN HONOR OF'
  const bg = ORANGE
  const accent = INK
  const fg = INK

  // FRONT
  const fc = document.createElement('canvas')
  fc.width = W
  fc.height = H
  const f = fc.getContext('2d')
  f.fillStyle = bg
  f.fillRect(0, 0, W, H)
  if (CORNER_COLOR[occasion]) paintCorner(f, CORNER_COLOR[occasion])
  trackedText(f, 280, label, font(700, 46), accent, 10)
  heart(f, W / 2, 560, 9, accent)
  centerText(f, 770, 'In honor of', font(500, 56), fg, 1100, 1.2)
  // Fit the honoree name on one line.
  let size = 190
  f.textAlign = 'center'
  f.textBaseline = 'middle'
  while (size > 80) {
    f.font = font(700, size)
    if (f.measureText(honoree).width <= 1150) break
    size -= 8
  }
  f.font = font(700, size)
  f.fillStyle = fg
  f.fillText(honoree, W / 2, 960)
  const endY = centerText(f, 1160, message, font(400, 58), fg, 1080)
  if (fromName) {
    f.font = font(700, 62)
    f.fillStyle = fg
    f.textAlign = 'center'
    f.textBaseline = 'middle'
    f.fillText(`From ${fromName}`, W / 2, Math.max(endY + 100, 1600))
  }

  // BACK
  const bc = document.createElement('canvas')
  bc.width = W
  bc.height = H
  const b = bc.getContext('2d')
  b.fillStyle = CREAM
  b.fillRect(0, 0, W, H)
  const qSize = drawQr(b, qrUrl, 0, 560, 700)
  b.textAlign = 'center'
  centerText(b, 560 + qSize + 110, `Scan to see the love sent in ${honoree}'s name`, font(700, 66), INK, 1100)
  b.font = font(700, 54)
  b.fillStyle = BURNT
  b.textAlign = 'center'
  b.textBaseline = 'middle'
  b.fillText('usinit.com', W / 2, 1640)
  const word = wording === 'good energy' ? 'good energy' : 'blessings'
  centerText(b, 1740, `Every scan sends ${word} into the world.`, font(400, 44), '#5A5A5A', 1100)

  return { front: fc.toDataURL('image/png'), back: bc.toDataURL('image/png') }
}
