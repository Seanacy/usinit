import { useEffect, useMemo, useRef, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { CENTRAL_TZ, deviceId, supabase } from '../lib/supabase'
import { fontCss, loadKindnessFonts } from '../lib/kindness'

// /dose/:code opens from a Host's own link or QR. There is no public page that lists it.
// The Host's own message shows first, then other Hosts (most scans brought in first), then Us In It's messages.
// A view counts only after a card stays on screen about 2 seconds.
const PAUSE_AFTER = 5

const today = () => new Date().toLocaleDateString('en-CA', { timeZone: CENTRAL_TZ })
const yesterday = () => new Date(Date.now() - 86400000).toLocaleDateString('en-CA', { timeZone: CENTRAL_TZ })
function readJson(k, d) { try { return JSON.parse(localStorage.getItem(k)) ?? d } catch { return d } }
function writeJson(k, v) { try { localStorage.setItem(k, JSON.stringify(v)) } catch { /* private mode */ } }

// Streak lives only on this phone. No sign up.
function bumpStreak() {
  const t = today()
  const s = readJson('dose_streak', { last: null, n: 0 })
  if (s.last === t) return s.n
  const n = s.last === yesterday() ? s.n + 1 : 1
  writeJson('dose_streak', { last: t, n })
  return n
}
// Messages this phone already saw today, so other Hosts' doses don't repeat them.
function seenToday() {
  const s = readJson('dose_seen', { day: null, ids: [] })
  return s.day === today() ? new Set(s.ids) : new Set()
}
function markSeen(id) {
  const s = seenToday(); s.add(id)
  writeJson('dose_seen', { day: today(), ids: [...s].slice(-300) })
}

function useNoIndex() {
  useEffect(() => {
    const m = document.createElement('meta')
    m.name = 'robots'; m.content = 'noindex, nofollow'
    document.head.appendChild(m)
    const t = document.title
    document.title = 'Daily Dose · Us In It'
    return () => { m.remove(); document.title = t }
  }, [])
}

export default function DailyDose() {
  useNoIndex()
  const { code: raw } = useParams()
  const code = String(raw || '').toUpperCase()
  const [d, setD] = useState(null)
  const [streak, setStreak] = useState(0)
  // ?look=1 is Admin peeking: nothing is counted.
  const look = useMemo(() => new URLSearchParams(window.location.search).has('look'), [])
  const device = useMemo(() => (look ? 'look' : deviceId()), [look])
  useEffect(() => {
    setD(null)
    supabase.rpc('dose_open', { p_code: code, p_device: device }).then(({ data }) => {
      setD(data || { status: 'none' })
      if (data?.status === 'ok' && !look) setStreak(bumpStreak())
    })
  }, [code, device, look])
  if (!d) return <div className="min-h-[100dvh] bg-black" />
  if (d.status !== 'ok') return (
    <div className="flex min-h-[100dvh] items-center justify-center bg-black px-6 text-center text-white">
      <p className="text-xl font-bold">This code isn't working right now.</p>
    </div>
  )
  return <Deck d={d} code={code} device={device} streak={streak} />
}

function buildDeck(d) {
  const seen = seenToday()
  const cards = Array.isArray(d.cards) ? d.cards : []
  const own = cards.filter((c) => c.own)
  const others = cards.filter((c) => !c.own && !seen.has(c.id))
  const house = (Array.isArray(d.house) ? d.house : []).filter((h) => !seen.has(h.id))
  const msgs = [
    ...own.map((c) => ({ ...c, kind: 'host' })),
    ...others.map((c) => ({ ...c, kind: 'host' })),
    ...house.map((h) => ({ ...h, kind: 'house' })),
  ]
  const deck = []
  msgs.forEach((m, i) => {
    deck.push(m)
    if (i + 1 === PAUSE_AFTER && msgs.length > PAUSE_AFTER) deck.push({ kind: 'pause', id: 'pause' })
  })
  deck.push({ kind: 'end', id: 'end' })
  return deck
}

function Deck({ d, code, device, streak }) {
  const deck = useMemo(() => buildDeck(d), [d])
  const [i, setI] = useState(0)
  const [x0, setX0] = useState(null)
  const counted = useRef(new Set())
  const card = deck[i]

  // Count a view only after the card stays on screen about 2 seconds.
  useEffect(() => {
    if (!card || (card.kind !== 'host' && card.kind !== 'house')) return
    const t = setTimeout(() => {
      if (counted.current.has(card.id)) return
      counted.current.add(card.id)
      markSeen(card.id)
      if (card.kind === 'host') supabase.rpc('dose_view', { p_host: card.id, p_from_code: code, p_device: device })
    }, 2000)
    return () => clearTimeout(t)
  }, [card, code, device])

  const next = () => setI((n) => Math.min(n + 1, deck.length - 1))
  const back = () => setI((n) => Math.max(n - 1, 0))
  const end = (e) => {
    if (x0 === null) return
    const dx = e.changedTouches[0].clientX - x0
    setX0(null)
    if (card.kind === 'pause') return
    if (dx < -50) next()
    else if (dx > 50) back()
  }
  const msgCount = deck.filter((c) => c.kind === 'host' || c.kind === 'house').length
  const msgIndex = deck.slice(0, i + 1).filter((c) => c.kind === 'host' || c.kind === 'house').length

  return (
    <div className="flex min-h-[100dvh] select-none flex-col bg-black text-white" onTouchStart={(e) => setX0(e.touches[0].clientX)} onTouchEnd={end}>
      <div className="flex items-center justify-between px-5 pt-5 text-sm">
        <span className="font-extrabold tracking-wide">Us In It</span>
        {streak > 0 && <span className="rounded-full bg-orange-600 px-3 py-1 font-bold">Day {streak} of kindness</span>}
      </div>
      <div className="flex flex-1 items-center justify-center px-5 py-6">
        <div key={card.id} className="w-full max-w-md animate-[fadein_.25s_ease-out]">
          {card.kind === 'host' && <HostCard c={card} device={device} code={code} />}
          {card.kind === 'house' && <HouseCard h={card} code={code} device={device} />}
          {card.kind === 'pause' && <PauseCard onGo={next} />}
          {card.kind === 'end' && <EndCard code={code} />}
        </div>
      </div>
      {(card.kind === 'host' || card.kind === 'house') && (
        <div className="flex items-center justify-between px-5 pb-6">
          <button type="button" onClick={back} disabled={i === 0} className="p-2 text-neutral-400 disabled:opacity-0">‹ back</button>
          <span className="text-sm text-neutral-400">{msgIndex} of {msgCount}</span>
          <button type="button" onClick={next} className="rounded-full bg-white px-5 py-2 font-bold text-black">Next ›</button>
        </div>
      )}
    </div>
  )
}

function Avatar({ c, accent = '#FF6A00' }) {
  if (c.photo) return <img src={c.photo} alt="" className="h-16 w-16 rounded-full border-2 object-cover" style={{ borderColor: accent }} />
  return <div className="flex h-16 w-16 items-center justify-center rounded-full border-2 bg-neutral-800 text-2xl font-extrabold" style={{ borderColor: accent }}>{(c.name || '?').slice(0, 1).toUpperCase()}</div>
}

// Small gray corner link on every message. Opens sign up so anyone can post their own.
function CreateLink({ code, dark = false }) {
  return <Link to={`/dose-host?from=${code}`} className={`absolute bottom-3 right-4 text-[11px] font-bold tracking-widest ${dark ? 'text-black/40' : 'text-neutral-500'}`}>CREATE?</Link>
}

// Two buttons: 👍 liked, 👍👍 really liked, each with the total count under it. Tap the one that is on to take it back. Your pick is remembered on this phone.
// Remembers each card's pick and counts while the page is open, so swiping away and back shows them again.
const reactCache = new Map()

export function React({ c, device, house = false }) {
  const key = `${c.id}|${c.message}`
  const first = reactCache.get(key) || { level: readJson('dose_react', {})[key] || 0, counts: { 1: c.likes || 0, 2: c.loves || 0 } }
  const [level, setLevel] = useState(first.level)
  const [counts, setCounts] = useState(first.counts)
  const save = (lv, cs) => reactCache.set(key, { level: lv, counts: cs })
  const pick = (want) => {
    const n = level === want ? 0 : want
    const y = { ...counts }
    if (level) y[level] = Math.max(0, y[level] - 1)
    if (n) y[n] += 1
    setCounts(y); setLevel(n); save(n, y)
    const all = readJson('dose_react', {}); if (n) all[key] = n; else delete all[key]
    writeJson('dose_react', all)
    ;(house ? supabase.rpc('dose_react_house', { p_msg: c.id, p_device: device, p_level: n }) : supabase.rpc('dose_react', { p_host: c.id, p_device: device, p_level: n })).then(({ data }) => {
      if (data && typeof data.likes === 'number') { const z = { 1: data.likes, 2: data.loves }; setCounts(z); save(n, z) }
    })
  }
  const cls = (on) => `rounded-full px-5 py-2 text-lg font-bold ${on ? 'bg-white text-black' : 'bg-neutral-800 text-white'}`
  const num = `mt-1 text-sm font-bold ${house ? 'text-orange-100' : 'text-neutral-300'}`
  return (
    <div className="mx-auto mb-4 flex items-start justify-center gap-4">
      <div className="text-center">
        <button type="button" onClick={() => pick(1)} aria-pressed={level === 1} className={cls(level === 1)}>👍</button>
        <p className={num}>{counts[1]}</p>
      </div>
      <div className="text-center">
        <button type="button" onClick={() => pick(2)} aria-pressed={level === 2} className={cls(level === 2)}>👍👍</button>
        <p className={num}>{counts[2]}</p>
      </div>
    </div>
  )
}

export function HostCard({ c, device, code, more = false }) {
  const [followed, setFollowed] = useState(false)
  useEffect(() => { loadKindnessFonts() }, [])
  const follow = () => {
    setFollowed(true)
    supabase.rpc('dose_follow', { p_host: c.id, p_device: device })
  }
  const accent = c.accent || '#FF6A00'
  return (
    <div className="relative overflow-hidden rounded-3xl bg-neutral-900 shadow-xl">
      {c.bg && <img src={c.bg} alt="" className="absolute inset-0 h-full w-full object-cover" />}
      {c.bg && <div className="absolute inset-0 bg-black" style={{ opacity: (c.fade ?? 70) / 100 }} />}
      <div className="relative p-6 pb-10">
        <div className="flex items-center gap-4">
          <Avatar c={c} accent={accent} />
          <div className="min-w-0 flex-1">
            <p className="truncate leading-tight" style={{ ...fontCss(c.name_font ?? 0, 20), color: accent }}>{c.name}</p>
            {c.own && <p className="text-xs text-orange-400">The Host you scanned</p>}
          </div>
        </div>
        <p className="my-8 text-center leading-snug text-white" style={fontCss(c.msg_font ?? 0, 30)}>{'\u201C'}{c.message}{'\u201D'}</p>
        <React c={c} device={device} />
        {c.social
          ? <a href={c.social} target="_blank" rel="noopener noreferrer nofollow" onClick={follow} className="block w-full rounded-full py-3 text-center text-lg font-bold text-black" style={{ background: accent }}>{followed ? 'Following ✓' : `Follow ${c.name}`}</a>
          : null}
        {more && <Link to={`/dose/${c.code}`} className="mt-4 block text-center text-sm font-bold underline" style={{ color: accent }}>See more kind messages ›</Link>}
        <CreateLink code={code} />
      </div>
    </div>
  )
}

function HouseCard({ h, code, device }) {
  return (
    <div className="relative rounded-3xl bg-orange-600 p-6 pb-10 shadow-xl">
      <p className="text-sm font-bold uppercase tracking-wide text-orange-100">A kind word from Us In It</p>
      <p className="my-8 text-center text-3xl font-extrabold leading-snug">{'\u201C'}{h.message}{'\u201D'}</p>
      <React house c={{ id: String(h.id).replace(/^h/, ''), message: h.message, likes: h.likes, loves: h.loves }} device={device} />
      <CreateLink code={code} dark />
    </div>
  )
}

function PauseCard({ onGo }) {
  return (
    <div className="rounded-3xl bg-neutral-900 p-8 text-center shadow-xl">
      <p className="text-5xl">☀️</p>
      <p className="mt-4 text-3xl font-extrabold">That's your dose.</p>
      <p className="mt-2 text-xl text-neutral-300">Keep going?</p>
      <button type="button" onClick={onGo} className="mt-8 w-full rounded-full bg-orange-600 py-3 text-lg font-bold">Keep going</button>
    </div>
  )
}

function EndCard({ code }) {
  return (
    <div className="rounded-3xl bg-neutral-900 p-8 text-center shadow-xl">
      <p className="text-5xl">🌙</p>
      <p className="mt-4 text-2xl font-extrabold">You've seen every message today.</p>
      <p className="mt-2 text-xl text-neutral-300">New ones tomorrow.</p>
      <Link to={`/dose-host?from=${code}`} className="mt-8 block w-full rounded-full bg-white py-3 text-lg font-bold text-black">Post your own message</Link>
    </div>
  )
}
