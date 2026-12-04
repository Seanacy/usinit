import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { SITE_URL, money, startCheckout, supabase, useStats } from '../lib/supabase'
import ShareQR from '../components/ShareQR'
import { GoalTracker } from './Home'
import { Notice } from '../components/Layout'
import { getRef } from '../lib/ref'

const LENGTHS = [[4, '1 month'], [8, '2 months'], [13, '3 months'], [26, '6 months'], [39, '9 months'], [52, '12 months']]
const lengthLabel = (w) => (LENGTHS.find((x) => x[0] === w) || [0, `${w} weeks`])[1]

export default function Support({ embedded = false, onBack }) {
  const stats = useStats()
  const [params] = useSearchParams()
  const ref = params.get('ref') || getRef()
  const weekly = stats?.settings?.supporter_weekly_amounts || [500, 1000, 2000, 5000]
  const onceAmts = stats?.settings?.supporter_onetime_amounts || [5000, 10000, 20000]
  const [mode, setMode] = useState('weekly')
  const [amount, setAmount] = useState(500)
  const holderCode = (params.get('holder') || '').replace(/[^0-9]/g, '').slice(0, 4)
  const [hinfo, setHinfo] = useState(null)
  useEffect(() => { if (holderCode) supabase.rpc('support_holder_info', { p_code: holderCode }).then(({ data }) => setHinfo(data || null)) }, [holderCode])
  const cuts = stats?.settings?.supporter_holder_cut || { 500: 100, 1000: 300, 2000: 500, 5000: 1000 }
  const cut = hinfo ? Number(cuts[String(amount)] || 0) : 0
  const [weeks, setWeeks] = useState(holderCode ? 13 : 8)
  const [once, setOnce] = useState(5000)
  const [custom, setCustom] = useState(false)
  const [other, setOther] = useState('')
  const onceBad = mode === 'once' && custom && (once < 500 || once > 1000000)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const price = stats?.price_per_scan_cents || 50
  const share = stats?.holder_share_cents || 40

  async function pay() {
    setErr(null); setBusy(true)
    try {
      if (mode === 'weekly') await startCheckout({ kind: 'supporter', plan_type: 'weekly', amount_cents: amount, weeks, ref, holder_code: hinfo ? holderCode : undefined })
      else await startCheckout({ kind: 'supporter', plan_type: 'one_time', amount_cents: once, ref })
    } catch (e) { setErr(e.message); setBusy(false) }
  }

  const choice = (active) => `rounded-xl border-2 px-3 py-4 text-lg font-extrabold transition ${active ? 'border-orange bg-orange text-ink' : 'border-neutral-300 dark:border-neutral-600'}`

  return (
    <div className={embedded ? '' : 'mx-auto max-w-xl px-4 py-8'}>
      {onBack && <button onClick={onBack} className="mb-4 font-bold underline">← Back</button>}
      <h1 className="h1">Your support pays people on our streets for scans.</h1>
      <div className="mt-4"><GoalTracker stats={stats} /></div>

      {hinfo && (
        <div className="mt-4 rounded-2xl border-2 border-orange bg-orange/10 p-4">
          <p className="text-lg font-extrabold">You're signing up with holder #{hinfo.code}{hinfo.first_name && hinfo.first_name !== 'Holder' ? ` (${hinfo.first_name})` : ''}.</p>
          <p className="mt-1">{mode === 'weekly' ? <>Each week, <b>{money(cut)}</b> of your {money(amount)} goes to them. The rest goes to the Community Fund.</> : 'Holder pay is for weekly plans. A one-time gift goes to the Community Fund.'}</p>
        </div>
      )}

      {mode === 'weekly' ? (
        <div className="mt-6 space-y-5">
          <div>
            <p className="label">Amount per week</p>
            <div className="grid grid-cols-4 gap-2">
              {weekly.map((a) => <button key={a} className={choice(amount === a)} onClick={() => setAmount(a)}>${a / 100}</button>)}
            </div>
          </div>
          <div>
            <p className="label">How long</p>
            <div className="grid grid-cols-3 gap-2">
              {LENGTHS.map(([w, label]) => (
                <button key={w} className={choice(weeks === w)} onClick={() => setWeeks(w)}>{label}<span className="block text-sm font-bold">{w} payments</span></button>
              ))}
            </div>
          </div>
          <p className="rounded-xl bg-neutral-100 px-4 py-3 text-lg font-bold dark:bg-neutral-800">
            {money(amount)} a week for {lengthLabel(weeks)} = {money(amount * weeks)} total. Ends on its own.
          </p>
        </div>
      ) : (
        <div className="mt-6">
          <p className="label">Give once</p>
          <div className="grid grid-cols-3 gap-2">
            {onceAmts.map((a) => <button key={a} className={choice(!custom && once === a)} onClick={() => { setCustom(false); setOnce(a) }}>${a / 100}</button>)}
          </div>
          <button className={`${choice(custom)} mt-2 w-full`} onClick={() => { setCustom(true); setOnce(Math.round((Number(other) || 0) * 100)) }}>
            A different amount
          </button>
          {custom && (
            <div className="mt-3">
              <label className="label" htmlFor="other-amt">Type your amount ($5 to $10,000)</label>
              <div className="flex items-center gap-2 rounded-xl border-2 border-orange px-4 py-3">
                <span className="text-2xl font-extrabold">$</span>
                <input id="other-amt" autoFocus inputMode="numeric" className="w-full bg-transparent text-2xl font-extrabold outline-none" placeholder="25"
                  value={other} onChange={(e) => { const v = e.target.value.replace(/[^0-9]/g, '').slice(0, 5); setOther(v); setOnce(Number(v || 0) * 100) }} />
              </div>
            </div>
          )}
        </div>
      )}

      <button className="btn-orange mt-6 w-full py-4 text-lg" onClick={pay} disabled={busy || onceBad}>
        {busy ? 'Opening checkout…' : mode === 'weekly' ? `Pay ${money(amount)} a week` : onceBad ? 'Type $5 to $10,000' : `Pay ${money(once)} once`}
      </button>
      <p className="muted mt-2 text-center text-sm">Apple Pay, Google Pay, Cash App Pay, or card. No account needed.</p>
      {err && <div className="mt-3"><Notice kind="error">{err}</Notice></div>}

      <button className="mt-5 w-full text-center font-bold underline" onClick={() => setMode(mode === 'weekly' ? 'once' : 'weekly')}>
        {mode === 'weekly' ? 'Prefer to give once?' : 'Back to weekly support'}
      </button>

      <div className="mt-6">
        <ShareQR inline url={`${SITE_URL}/support${ref ? `?ref=${encodeURIComponent(ref)}` : ''}`} title="Support Us In It" label="Full screen" printTo="/support/print" />
        <p className="muted mt-1 text-center text-sm">Show it so people can scan it, or share it with anyone.</p>
      </div>

      <div className="card mt-6 space-y-3">
        <h2 className="h2">How a holder earns money</h2>
        <ol className="list-decimal space-y-2 pl-5">
          <li><b>A holder stands in a busy spot</b> with their own QR code, like on a sidewalk, in a park, or at an event.</li>
          <li><b>You scan it with your phone camera.</b> Scanning is free for you.</li>
          <li><b>Each scan pays the holder {money(share)}.</b> Local businesses pay for the scans by showing a short ad. When there’s no ad, our Community Fund pays.</li>
          <li><b>Want to do more?</b> You can give the holder money directly. $2 to $5 helps a lot, and more goes even further.</li>
          <li><b>The holder cashes out</b> to Cash App, Venmo, or their bank once they reach $10.</li>
        </ol>
        <p className="muted text-sm">One scan per phone per day counts for each holder, so please scan once and share the code with a friend.</p>
      </div>

      <div className="muted mt-6 space-y-2 text-sm">
        <p>Every scan costs {money(price)}: {money(share)} goes to the holder, {money(price - share)} keeps Us In It running and growing. <Link to="/about" className="font-bold underline">See where it goes</Link></p>
        <p>Your support goes into the Us In It Community Fund, which pays holders for scans when no paid messages are running. If a holder signed you up, part of each weekly payment goes to that holder, as shown above. Us In It is a business, not a charity. Support is not tax-deductible. Card processing fees come out first. You can cancel anytime from your email receipt.</p>
      </div>
    </div>
  )
}
