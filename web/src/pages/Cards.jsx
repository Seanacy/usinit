import { useEffect, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { money, startCheckout, supabase } from '../lib/supabase'
import { Notice } from '../components/Layout'

// /cards: buy an "In honor of" tribute card. Not linked from anywhere yet and marked noindex until it is switched on.
const OCCASIONS = [
  ['birthday', 'Birthday'], ['mothers_day', "Mother's Day"], ['christmas', 'Christmas or holidays'], ['wedding', 'Wedding'],
  ['baby', 'New baby'], ['anniversary', 'Anniversary'], ['fathers_day', "Father's Day"], ['graduation', 'Graduation'],
  ['thank_you', 'Thank you or teachers'], ['funeral', 'Funeral or sympathy'], ['get_well', 'Get well'],
]

// Same words that are printed on the card and shown on its page.
function previewMessage(occasion, wording, name) {
  const n = name.trim() || 'Name'
  const lead = {
    birthday: `Happy birthday, ${n}. Love was sent into the world in your name today.`,
    mothers_day: `Happy Mother's Day, ${n}. Love was sent into the world in your name.`,
    christmas: 'This year, our gift is love sent into the world in your name.',
    wedding: 'Love was sent into the world in your names today.',
    baby: `Welcome, ${n}. Love was sent into the world in your name.`,
    anniversary: 'Another year of love, and more sent into the world in your names.',
    fathers_day: `${n}, thank you for everything you do. We sent love into the world in your name.`,
    graduation: 'Love was sent into the world in your name.',
    thank_you: `${n}, thank you. We sent love into the world in your name.`,
  }[occasion] || 'Love was sent into the world in your name.'
  const w = wording === 'good energy' ? 'good energy will find its way back to ' : 'blessings will find their way back to '
  return `${lead.replace(/\.$/, '')}, so ${w}${occasion === 'funeral' ? 'everyone who loved you.' : 'you all year.'}`
}

// Corner color per occasion (same as the card maker). Base is always orange.
const CORNER = {
  birthday: '#e94078', mothers_day: '#a569c8', christmas: '#1f5c3e', wedding: '#fff4e6', baby: '#78b4e6',
  anniversary: '#961e32', fathers_day: '#1e3a5f', graduation: '#fac846', thank_you: '#1e8c84', funeral: '#111111', get_well: '#78c896',
}

function useNoIndex() {
  useEffect(() => {
    const m = document.createElement('meta')
    m.name = 'robots'; m.content = 'noindex, nofollow'
    document.head.appendChild(m)
    return () => m.remove()
  }, [])
}

export default function Cards() {
  useNoIndex()
  const [params] = useSearchParams()
  const [f, setF] = useState({ occasion: 'birthday', wording: 'good energy', honoree: '', from_name: '', scans: 20, email: '', code: (params.get('code') || '').toUpperCase() })
  const [quote, setQuote] = useState(null)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })

  // Live price from the database (the checkout checks it again on the server).
  useEffect(() => {
    let live = true
    const t = setTimeout(() => {
      supabase.rpc('card_quote', { p_code: f.code, p_scans: f.scans }).then(({ data }) => { if (live) setQuote(data || null) })
    }, 250)
    return () => { live = false; clearTimeout(t) }
  }, [f.code, f.scans])

  const [list10, list20] = [2500, 2900]
  const codeTyped = f.code.trim() !== ''
  const price = quote?.price_cents ?? (f.scans === 10 ? list10 : list20)

  async function pay(e) {
    e.preventDefault(); setErr(null)
    if (!f.honoree.trim()) return setErr('Type the name this card honors.')
    if (!/^\S+@\S+\.\S+$/.test(f.email.trim())) return setErr('Type your email so we can send your receipt.')
    setBusy(true)
    try { await startCheckout({ kind: 'card', ...f, honoree: f.honoree.trim(), from_name: f.from_name.trim(), email: f.email.trim(), code: f.code.trim() }) } catch (x) { setErr(x.message); setBusy(false) }
  }

  const corner = CORNER[f.occasion] || '#111111'
  return (
    <div className="mx-auto max-w-xl px-4 py-8">
      <h1 className="h1">Send love into the world in someone's name</h1>
      <p className="muted mt-2">A printed 5x7 card that honors someone you care about. Each card pays real locals on our streets who hold Us In It codes. The card's own page shows the real count as scans happen.</p>

      <form onSubmit={pay} className="mt-6 space-y-5">
        <div>
          <p className="font-bold">1. Pick the size</p>
          <div className="mt-2 grid grid-cols-2 gap-3">
            {[[10, list10], [20, list20]].map(([n, p]) => (
              <button type="button" key={n} onClick={() => setF({ ...f, scans: n })} className={`rounded-2xl border-2 p-4 text-left ${f.scans === n ? 'border-orange-500 bg-orange-50 dark:bg-orange-950' : 'border-neutral-300 dark:border-neutral-600'}`}>
                <p className="text-2xl font-extrabold">{n} scans</p>
                <p className="muted text-sm">{money(p)}{n === 20 ? ' · most gifted' : ''}</p>
              </button>
            ))}
          </div>
        </div>

        <div>
          <p className="font-bold">2. Pick the occasion</p>
          <select className="input mt-2 w-full" value={f.occasion} onChange={set('occasion')}>{OCCASIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <div className="mt-2 grid grid-cols-2 gap-3">
            {[['good energy', 'Good energy'], ['blessings', 'Blessings']].map(([v, l]) => (
              <button type="button" key={v} onClick={() => setF({ ...f, wording: v })} className={`rounded-xl border-2 p-3 font-bold ${f.wording === v ? 'border-orange-500 bg-orange-50 dark:bg-orange-950' : 'border-neutral-300 dark:border-neutral-600'}`}>{l}</button>
            ))}
          </div>
        </div>

        <div>
          <p className="font-bold">3. Who is it for?</p>
          <input className="input mt-2 w-full" maxLength={40} placeholder="Name on the card (like Mom)" value={f.honoree} onChange={set('honoree')} />
          <input className="input mt-2 w-full" maxLength={40} placeholder="From (your name, optional)" value={f.from_name} onChange={set('from_name')} />
        </div>

        <div>
          <p className="font-bold">Your card</p>
          <div className="relative mx-auto mt-2 aspect-[5/7] w-full max-w-xs overflow-hidden rounded-xl shadow-lg" style={{ backgroundColor: '#F27022' }}>
            <div className="absolute inset-0" style={{ background: `radial-gradient(circle at 100% 100%, ${corner} 0%, ${corner}00 62%)` }} />
            <div className="absolute inset-0 flex flex-col items-center justify-center p-6 text-center text-[#111]">
              <p className="text-[11px] font-extrabold uppercase tracking-widest">In honor of</p>
              <p className="mt-1 text-2xl font-extrabold leading-tight">{f.honoree.trim() || 'Name'}</p>
              <p className="mt-4 text-xs leading-relaxed">{previewMessage(f.occasion, f.wording, f.honoree)}</p>
              {f.from_name.trim() && <p className="mt-3 text-xs font-bold">From {f.from_name.trim()}</p>}
            </div>
          </div>
          <p className="muted mt-2 text-center text-xs">Preview. The printed card matches this design.</p>
        </div>

        <div>
          <p className="font-bold">4. Your email and code</p>
          <input className="input mt-2 w-full" type="email" placeholder="Your email (for the receipt)" value={f.email} onChange={set('email')} />
          <input className="input mt-2 w-full uppercase" placeholder="Creator code (optional)" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.toUpperCase() })} />
          {codeTyped && quote && (quote.valid
            ? <p className="mt-1 text-sm font-bold text-green-700 dark:text-green-400">Code works. {quote.creator_name} gets paid when you use it. You save {money(quote.discount_cents)}.</p>
            : <p className="mt-1 text-sm font-bold text-red-600">That code isn't valid.</p>)}
        </div>

        <div className="card">
          <p className="muted text-sm">Total</p>
          <p className="text-3xl font-extrabold">{money(price)}</p>
          {quote?.valid && <p className="muted text-sm line-through">{money(quote.list_cents)}</p>}
          <p className="muted mt-2 text-xs">Printed 5x7 card, mailed to you in the US. You type your address on the next screen. Every dollar of scan money goes to the Community Fund first, then to holders as locals scan. Cards are filled oldest first, and your card's page shows the real count.</p>
        </div>

        {err && <Notice kind="error">{err}</Notice>}
        {quote && quote.shop_on === false
          ? <button type="button" disabled className="btn-orange w-full opacity-60">Cards open soon</button>
          : <button className="btn-orange w-full" disabled={busy}>{busy ? 'One moment…' : `Pay ${money(price)}`}</button>}
      </form>
    </div>
  )
}
