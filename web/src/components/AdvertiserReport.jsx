import { useEffect, useState } from 'react'
import { supabase, money } from '../lib/supabase'

const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const hourLabel = (h) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? ' AM' : ' PM'}`
const dayLabel = (d) => new Date(d + 'T12:00:00').toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

function Bars({ rows, label }) {
  const max = Math.max(1, ...rows.map((r) => r.n))
  return (
    <div className="mt-2 space-y-1">
      {rows.map((r) => (
        <div key={r.key} className="flex items-center gap-2 text-sm">
          <span className="w-24 shrink-0">{label(r)}</span>
          <div className="h-4 flex-1 rounded bg-neutral-200 dark:bg-neutral-700">
            <div className="h-4 rounded bg-orange" style={{ width: `${Math.max(4, (r.n / max) * 100)}%` }} />
          </div>
          <b className="w-8 text-right">{r.n}</b>
        </div>
      ))}
    </div>
  )
}

// Results for the signed in business. Every number is a real count from our records, and only this business sees it.
export default function AdvertiserReport() {
  const [days, setDays] = useState(30)
  const [r, setR] = useState(undefined)
  useEffect(() => {
    setR(undefined)
    supabase.rpc('advertiser_report', { p_days: days }).then(({ data }) => setR(data || null))
  }, [days])

  if (r === undefined) return <p className="muted">Loading your results…</p>
  if (r === null) return <p className="muted">No results yet.</p>

  const best = [...r.by_hour].sort((a, b) => b.n - a.n)[0]
  const bestDay = [...r.by_weekday].sort((a, b) => b.n - a.n)[0]
  const perScan = r.paid_scans > 0 ? r.spent_cents / r.paid_scans : 0
  const low = r.scans_left < 20

  return (
    <div className="space-y-4">
      <div className="flex gap-2">
        {[7, 30, 90].map((d) => (
          <button key={d} type="button" onClick={() => setDays(d)} className={`flex-1 rounded-xl border-2 py-2 font-bold ${days === d ? 'border-orange bg-orange/10' : 'border-neutral-300 dark:border-neutral-600'}`}>Last {d} days</button>
        ))}
      </div>

      <div className="card">
        <p className="muted text-sm">Real scans of your ads, last {r.days} days</p>
        <p className="text-4xl font-extrabold">{r.paid_scans}</p>
        <table className="mt-2 w-full text-left text-sm"><tbody>
          <tr className="border-t"><td className="py-1.5">Different people who scanned</td><td className="py-1.5 text-right font-extrabold">{r.people}</td></tr>
          <tr className="border-t"><td className="py-1.5">Holders you helped earn</td><td className="py-1.5 text-right font-extrabold">{r.holders}</td></tr>
          <tr className="border-t"><td className="py-1.5">You spent</td><td className="py-1.5 text-right font-extrabold">{money(r.spent_cents)}</td></tr>
          {r.paid_scans > 0 && <tr className="border-t"><td className="py-1.5">Average cost per scan</td><td className="py-1.5 text-right font-extrabold">{money(Math.round(perScan))}</td></tr>}
          <tr className="border-t"><td className="py-1.5">Coupons saved</td><td className="py-1.5 text-right font-extrabold">{r.coupons_saved}</td></tr>
          <tr className="border-t"><td className="py-1.5">Walk-ins (coupon used in your store)</td><td className="py-1.5 text-right font-extrabold">{r.walk_ins}</td></tr>
          <tr className="border-t"><td className="py-1.5">Button taps, all time</td><td className="py-1.5 text-right font-extrabold">{r.taps_all_time}</td></tr>
        </tbody></table>
        {r.trial_scans > 0 && <p className="muted mt-2 text-xs">Not counted above: {r.trial_scans} free trial {r.trial_scans === 1 ? 'scan' : 'scans'}, paid for by the Community Fund.</p>}
      </div>

      {r.paid_scans === 0 ? (
        <div className="card"><p>No paid scans in this time yet. When people scan your ad, you will see when and where right here.</p></div>
      ) : (
        <>
          {best && <div className="card"><p className="font-extrabold">Best time: {hourLabel(best.hour)} hour{bestDay ? `, most on ${DOW[bestDay.dow]}s` : ''}</p></div>}
          <div className="card"><p className="font-extrabold">Scans by day</p>
            <Bars rows={r.by_day.map((x) => ({ ...x, key: x.day }))} label={(x) => dayLabel(x.day)} /></div>
          <div className="card"><p className="font-extrabold">Scans by time of day</p>
            <Bars rows={r.by_hour.map((x) => ({ ...x, key: x.hour }))} label={(x) => hourLabel(x.hour)} /></div>
          <div className="card"><p className="font-extrabold">Scans by area</p>
            <Bars rows={r.by_zone.map((x, i) => ({ ...x, key: x.zone + i }))} label={(x) => x.zone} /></div>
          <div className="card"><p className="font-extrabold">Scans by ad</p>
            <Bars rows={r.by_ad.map((x, i) => ({ ...x, key: x.headline + i }))} label={(x) => x.headline} /></div>
        </>
      )}

      <div className={`card ${low ? 'border-2 border-orange' : ''}`}>
        <p className="muted text-sm">Ad money left</p>
        <p className="text-2xl font-extrabold">{money(r.balance_cents)} <span className="muted text-sm font-normal">(about {r.scans_left} scans)</span></p>
        {low && <p className="mt-1 text-sm font-bold">Running low. Add money in My money so your ad keeps showing.</p>}
      </div>
    </div>
  )
}
