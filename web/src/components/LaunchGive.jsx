import { useEffect, useState } from 'react'
import { money, startCheckout, supabase } from '../lib/supabase'
import { getRef } from '../lib/ref'
import { Notice } from './Layout'

// "Give $3": $2 goes to the holder, $1 goes to the Community Fund to help launch Us In It.
// Amounts come from settings (launch_give_cents, launch_give_holder_cents). Card fee is added on top.
export function useLaunchGive() {
  const [g, setG] = useState(null)
  useEffect(() => { supabase.rpc('launch_give_stats').then(({ data }) => setG(data || null)) }, [])
  return g
}

export function cardTotal(cents, s = {}) {
  const pct = Number(s.stripe_fee_pct ?? 2.9) / 100, fixed = Number(s.stripe_fee_fixed_cents ?? 30)
  return Math.ceil((cents + fixed) / (1 - pct))
}

export function LaunchGiveBox({ code, firstName, scanId, settings, from, compact, onStart }) {
  const g = useLaunchGive()
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState(null)
  const [pick, setPick] = useState(null) // cents, or 'other'
  const [other, setOther] = useState('')
  if (!g || !g.on) return null
  const base = g.give_cents, baseHolder = g.holder_cents
  const choices = [base, 500, 1000, 2000].filter((c, i, a) => c >= base && a.indexOf(c) === i)
  const otherCents = Math.round(Number(String(other).replace(/[^0-9.]/g, '')) * 100)
  const give = pick === 'other' ? otherCents : (pick ?? base)
  const valid = Number.isFinite(give) && give >= base && give <= 50000
  const toHolder = valid ? Math.min(give, Math.round(give * baseHolder / base)) : 0
  const toFund = valid ? give - toHolder : 0
  const total = valid ? cardTotal(give, settings) : 0
  async function go() {
    if (!valid) { setErr(`Pick an amount from ${money(base)} to $500.`); return }
    setErr(null); setBusy(true)
    try { await onStart?.() } catch { /* tracking only */ }
    try { await startCheckout({ holder_code: code, scan_id: scanId, ref: getRef(), from, amount_cents: give }, 'launch-give') } catch (e) { setErr(e.message); setBusy(false) }
  }
  const chip = (on) => `rounded-xl border-2 px-3 py-2 font-extrabold ${on ? 'border-orange bg-orange text-ink' : 'border-neutral-300 dark:border-neutral-600'}`
  return (
    <div className={`rounded-2xl border-2 border-orange bg-orange/10 p-4 ${compact ? '' : 'mt-3'}`}>
      <p className="text-lg font-extrabold">Give {valid ? money(give) : 'any amount'}</p>
      <div className="mt-2 grid grid-cols-5 gap-2" role="group" aria-label="Pick an amount">
        {choices.map((c) => (
          <button key={c} type="button" className={chip(give === c && pick !== 'other')} onClick={() => { setPick(c); setErr(null) }}>{money(c).replace('.00', '')}</button>
        ))}
        <button type="button" className={chip(pick === 'other')} onClick={() => setPick('other')}>Other</button>
      </div>
      {pick === 'other' && (
        <div className="mt-2">
          <label className="sr-only" htmlFor="give-other">Amount in dollars</label>
          <input id="give-other" className="input" inputMode="decimal" placeholder={`$${base / 100} or more`} value={other} autoFocus onChange={(e) => setOther(e.target.value)} />
        </div>
      )}
      {valid && (
        <ul className="mt-3 space-y-1 text-sm">
          <li>💸 <b>{money(toHolder)}</b> goes straight to {firstName}</li>
          <li>🚀 <b>{money(toFund)}</b> helps launch Us In It, so holders get paid for every scan</li>
        </ul>
      )}
      {valid && <p className="muted mt-2 text-xs">{money(give)} + card fee {money(total - give)} = {money(total)}. Not tax-deductible.</p>}
      {err && <div className="mt-2"><Notice kind="error">{err}</Notice></div>}
      <button className="btn-orange mt-3 w-full py-3 text-lg" onClick={go} disabled={busy || !valid}>{busy ? 'Opening checkout…' : valid ? `Give ${money(give)}` : 'Pick an amount'}</button>
      {code && <a href={`/support?holder=${code}`} className="mt-3 block text-center font-bold underline">Or support {firstName && firstName !== 'Holder' ? firstName : 'this holder'} every week →</a>}
    </div>
  )
}
