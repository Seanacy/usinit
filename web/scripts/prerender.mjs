// Runs after `vite build`. Saves a finished HTML copy of each public page so AI tools and
// Google can read the text. Safe by design: any failure leaves the normal site untouched.
import fs from 'node:fs'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { JSDOM } from 'jsdom'

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..')
const dist = path.join(root, 'dist')
const SITE = 'https://www.usinit.com'

// [title, description, optional extra structured data]. Words match what people search:
// ways to earn extra money in Minneapolis, and low cost local advertising.
const ADS_SERVICE = {
  '@context': 'https://schema.org',
  '@type': 'Service',
  name: 'Local advertising with Us In It',
  serviceType: 'Local advertising',
  description: 'Sponsor a kind message or an ad that real locals see on Minneapolis and Twin Cities streets. Pick the zone around your business and pay only for real scans by real people. No bidding.',
  provider: { '@id': `${SITE}/#org` },
  areaServed: [{ '@type': 'City', name: 'Minneapolis' }, { '@type': 'City', name: 'Saint Paul' }],
  url: `${SITE}/advertise`,
}
const PAGES = {
  '/': ['Us In It: Share kindness and get paid in Minneapolis', 'Spread kindness in Minneapolis. Get a free QR code and get paid for every real scan. Local businesses get low cost advertising and pay only for real scans.'],
  '/holder': ['Earn extra money in Minneapolis sharing kindness | Us In It', 'Need extra money? Get a free Us In It QR code and get paid for every real scan in Minneapolis and the Twin Cities. Sign up on any phone or library computer.'],
  '/advertise': ['Low cost local advertising in Minneapolis | Us In It', 'Sponsor kindness and reach real locals on Twin Cities streets. Pick the zone around your business and pay only for real scans by real people. No bidding.', ADS_SERVICE],
  '/how': ['How Us In It works: share kindness, get paid in Minneapolis', 'Local businesses sponsor kind messages. Locals get a free QR code, show it where people walk by, and get paid for every real scan. Cash out to Cash App, Venmo, or a bank.'],
  '/about': ['About Us In It: kindness and local income in Minneapolis', 'Us In It is a Minneapolis platform where local people and businesses sponsor kindness and locals get paid to share it. Learn who we are and why we built it.'],
  '/support': ['Support the Us In It launch', 'Supporters fund scans so holders get paid while local businesses come on board.'],
  '/fund': ['Us In It Community Fund', 'See how the Community Fund pays for scans so holders get paid.'],
  '/earn': ['More ways to earn extra money | Us In It', 'Three ways Us In It holders in Minneapolis earn extra money: bring a supporter, bring a holder, or become a Team Lead.'],
  '/contact': ['Contact Us In It in Minneapolis', 'Get in touch with the Us In It team in Minneapolis.'],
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
  for (const [route, [title, desc, ld]] of Object.entries(PAGES)) {
    try {
      const body = await entry.render(route)
      const text = body.replace(/<script[\s\S]*?<\/script>/g, '').replace(/<style[\s\S]*?<\/style>/g, '').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ').trim()
      if (text.length < 300) { skipped.push(`${route} (only ${text.length} characters of text)`); continue }
      const url = SITE + (route === '/' ? '/' : route)
      let html = shell
        .replace(/<title>[\s\S]*?<\/title>/, `<title>${esc(title)}</title>`)
        .replace(/<meta name="description"[^>]*>/, `<meta name="description" content="${esc(desc)}" />\n    <link rel="canonical" href="${url}" />\n    <meta property="og:title" content="${esc(title)}" />\n    <meta property="og:description" content="${esc(desc)}" />\n    <meta property="og:url" content="${url}" />\n    <meta name="twitter:title" content="${esc(title)}" />\n    <meta name="twitter:description" content="${esc(desc)}" />${ld ? `\n    <script type="application/ld+json">${JSON.stringify(ld).replace(/</g, '\\u003c')}</script>` : ''}`)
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

  const today = new Date().toISOString().slice(0, 10)
  const urls = made.map((m) => m.split(' ')[0]).map((r) => `  <url><loc>${SITE}${r === '/' ? '/' : r}</loc><lastmod>${today}</lastmod></url>`).join('\n')
  fs.writeFileSync(path.join(dist, 'sitemap.xml'), `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`)
  console.log('prerender saved:', made.join(', ') || 'none')
  if (skipped.length) console.log('prerender skipped:', skipped.join('; '))
}

main().then(() => process.exit(0)).catch((e) => { console.warn('prerender failed, site left as normal:', e && e.message); process.exit(0) })
