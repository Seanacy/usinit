// Runs after `vite build`. Saves a finished HTML copy of each public page so AI tools and
// Google can read the text. Safe by design: any failure leaves the normal site untouched.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const SITE = 'https://www.usinit.com'

const PAGES = {
  '/': ['Us In It: local businesses sponsor kindness, locals get paid to share it', 'Local businesses and people sponsor kind messages. Locals hold a free QR code, people scan it, and the holder gets paid for every real scan.'],
  '/how': ['How Us In It works', 'Local businesses pay to share ads. Holders get a free QR code, show it where people walk by, and get paid for every real scan. Cash out to Cash App, Venmo, or a bank.'],
  '/about': ['About Us In It', 'Us In It lets local businesses pay people on our streets to share their messages. Learn who we are and why we built it.'],
  '/advertise': ['Sponsor kindness with Us In It', 'Local businesses sponsor kind messages that real people share on the street. Every scan is a real person who saw your message.'],
  '/support': ['Support the Us In It launch', 'Supporters fund scans so holders get paid while local businesses come on board.'],
  '/fund': ['Us In It Community Fund', 'See how the Community Fund pays for scans so holders get paid.'],
  '/earn': ['Earn with Us In It', 'Ways to earn with Us In It.'],
  '/contact': ['Contact Us In It', 'Get in touch with the Us In It team in Minneapolis.'],
}

const esc = (s) => s.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;')

async function main() {
  const shellPath = path.join(dist, '_shell.html')
  if (!fs.existsSync(shellPath)) throw new Error('_shell.html missing; nothing to do')
  const shell = fs.readFileSync(shellPath, 'utf8')

  // Fake browser so pages that touch window/document can render on the server.
  const dom = new JSDOM('<!doctype html><html><body></body></html>', { url: SITE + '/' })
  const g = globalThis
  g.window = dom.window; g.document = dom.window.document
  g.localStorage = dom.window.localStorage; g.sessionStorage = dom.window.sessionStorage
  g.HTMLElement = dom.window.HTMLElement; g.Element = dom.window.Element; g.Node = dom.window.Node
  try { g.navigator = dom.window.navigator } catch { /* node already has one */ }

  const { createServer } = await import('vite')
  const vite = await createServer({ root, appType: 'custom', server: { middlewareMode: true }, logLevel: 'error' })
  const entry = await vite.ssrLoadModule('/src/entry-server.jsx')

  const made = [], skipped = []
  for (const [route, [title, desc]] of Object.entries(PAGES)) {
    try {
      const body = await entry.render(route)
      const text = body.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      if (text.length < 300) { skipped.push(`${route} (only ${text.length} characters of text)`); continue }
      const url = SITE + (route === '/' ? '/' : route)
      let html = shell
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
        .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(desc)}" />\n    <link rel="canonical" href="${url}" />\n    <meta property="og:title" content="${esc(title)}" />\n    <meta property="og:description" content="${esc(desc)}" />\n    <meta property="og:url" content="${url}" />`)
        .replace('<div id="root"></div>', `<div id="root">${body}</div>`)
      const out = route === '/' ? path.join(dist, 'index.html') : path.join(dist, route.slice(1), 'index.html')
      fs.mkdirSync(path.dirname(out), { recursive: true })
      fs.writeFileSync(out, html)
      made.push(`${route} (${text.length} characters)`)
    } catch (e) {
      skipped.push(`${route} (${e.message})`)
    }
  }
  await vite.close()

  const urls = made.map((m) => m.split(' ')[0]).map((r) => `  <url><loc>${SITE}${r === '/' ? '/' : r}</loc></url>`).join('\n')
  fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`)
  console.log('prerender saved:', made.join(', ') || 'none')
  if (skipped.length) console.log('prerender skipped:', skipped.join('; '))
}

main().then(() => process.exit(0)).catch((e) => { console.warn('prerender failed, site left as normal:', e && e.message); process.exit(0) })
