import { useEffect, useState } from 'react'
import { supabase, money } from '../lib/supabase'

const day = (t) => new Date(t).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric', timeZone: 'America/Chicago' })

// Zone sponsors: one business is the only ad shown in its own zone until its prepaid scans are used.
// Collect the money first (the business adds ad money), then start the sponsorship here.
export default function AdminSponsors() {
  const [rows, setRows] = useState(undefined)
  const [advs, setAdvs] = useState([])
  const [zones, setZones] = useState([])
  const [adv, setAdv] = useState('')
  const [zone, setZone] = useState('')
  const [cap, setCap] = useState('1000')
  const [msg, setMsg] = useState(null)

  async function load() {
    const { data } = await supabase.rpc('admin_sponsorship_list'); setRows(data || [])
    const { data: a } = await supabase.from('advertisers').select('id,business_name').order('business_name'); setAdvs(a || [])
  }
  useEffect(() => { load() }, [])
  useEffect(() => {
    setZone('')
    if (!adv) return setZones([])
    supabase.from('advertising_zones').select('id,name').eq('advertiser_id', adv).then(({ data }) => setZones(data || []))
  }, [adv])

  async function start(e) {
    e.preventDefault(); setMsg(null)
    const n = parseInt(cap, 10)
    if (!adv || !zone || !(n >= 1)) return setMsg('Pick a business, a zone, and a number of scans.')
    const { error } = await supabase.rpc('admin_start_sponsorship', { p_adv: adv, p_zone: zone, p_cap: n, p_days: 90 })
    if (error) return setMsg(error.message)
    setMsg('Sponsorship started.'); load()
  }
  async function end(id) {
    if (!window.confirm('End this sponsorship now? Other businesses can show in that zone again.')) return
    const { error } = await supabase.rpc('admin_end_sponsorship', { p_id: id })
    if (error) setMsg(error.message); else { setMsg('Sponsorship ended.'); load() }
  }

  return (
    <div className="card space-y-3">
      <h2 className="h2">Zone sponsors</h2>
      <p className="muted text-sm">A sponsor is the only business shown in its own zone until its prepaid scans are used (or 90 days pass). Suggested: $500 for 1,000 scans. Have them add the ad money first, then start it here. The sponsor must have drawn its zone and have an approved, active ad with ad money, or other businesses are not blocked.</p>
      <form onSubmit={start} className="space-y-2">
        <select className="input" value={adv} onChange={(e) => setAdv(e.target.value)}>
          <option value="">Pick the business</option>
          {advs.map((a) => <option key={a.id} value={a.id}>{a.business_name}</option>)}
        </select>
        <select className="input" value={zone} onChange={(e) => setZone(e.target.value)} disabled={!adv}>
          <option value="">{adv && zones.length === 0 ? 'This business has no zone yet' : 'Pick their zone'}</option>
          {zones.map((z) => <option key={z.id} value={z.id}>{z.name}</option>)}
        </select>
        <label className="block"><span className="label">Scans included</span><input className="input" inputMode="numeric" value={cap} onChange={(e) => setCap(e.target.value.replace(/[^0-9]/g, ''))} /></label>
        <button className="btn-black w-full" disabled={!adv || !zone}>Start sponsorship</button>
      </form>
      {msg && <p className="text-sm font-bold">{msg}</p>}
      {rows === undefined ? <p className="muted">Loading…</p> : rows.length === 0 ? <p className="muted text-sm">No sponsors yet.</p> : rows.map((s) => (
        <div key={s.id} className="rounded-xl border-2 border-neutral-300 p-3 dark:border-neutral-600">
          <p className="font-extrabold">{s.business} · {s.zone} <span className={`pill ${s.running ? 'bg-green-100 text-green-800' : 'bg-neutral-200 text-neutral-700'}`}>{s.running ? 'running' : 'done'}</span></p>
          <p className="text-sm">Scans used: <b>{s.used}</b> of {s.scan_cap} ({s.left} left) · Started {day(s.starts_at)} · Ends by {day(s.ends_at)}</p>
          <p className="muted text-sm">Their ad money: {money(s.sponsor_balance_cents)}</p>
          {s.running && <button type="button" className="btn-outline mt-2 py-2" onClick={() => end(s.id)}>End now</button>}
        </div>
      ))}
    </div>
  )
}
