import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const SITE = 'https://usinit.com'
const OCCASIONS = [
  ['birthday', 'Birthday'], ['mothers_day', "Mother's Day"], ['christmas', 'Christmas / holidays'], ['wedding', 'Wedding'],
  ['baby', 'New baby'], ['anniversary', 'Anniversary'], ['fathers_day', "Father's Day"], ['graduation', 'Graduation'],
  ['thank_you', 'Thank you / teachers'], ['funeral', 'Funeral / sympathy'], ['get_well', 'Get well'], ['other', 'Other'],
]


const money = (c) => `$${((Number(c) || 0) / 100).toFixed(2)}`

// Paid card orders: what to print, where to mail it, and when to mark it shipped (which pays the creator).
function CardOrders() {
  const [rows, setRows] = useState(undefined)
  const [msg, setMsg] = useState(null)
  async function load() { const { data, error } = await supabase.rpc('admin_card_orders'); if (error) setMsg(error.message); setRows(data || []) }
  useEffect(() => { load() }, [])
  async function setStatus(o, status) {
    let tracking = null
    if (status === 'shipped') tracking = window.prompt('Tracking number (optional)') || null
    if (status === 'refunded' && !window.confirm('Mark this order refunded? Issue the refund in Stripe too. The card page turns off and the creator is not paid.')) return
    const { error } = await supabase.rpc('admin_set_card_order', { p_id: o.id, p_status: status, p_tracking: tracking })
    if (error) return setMsg(error.message)
    load()
  }
  return (
    <div className="card space-y-3">
      <h2 className="h2">Card orders</h2>
      <p className="muted text-sm">Print each card with its QR code, mail it, then tap Shipped. Shipped is what pays the creator.</p>
      {msg && <p className="text-sm font-bold">{msg}</p>}
      {rows === undefined ? <p className="muted">Loading…</p> : rows.length === 0 ? <p className="muted text-sm">No orders yet.</p> : rows.map((o) => {
        const a = o.ship?.address || {}
        return (
          <div key={o.id} className="rounded-xl border-2 border-neutral-300 p-3 dark:border-neutral-600">
            <p className="font-extrabold">{o.honoree} <span className="muted text-sm">({o.occasion}, {o.wording}, {o.scans} scans) · {o.status.toUpperCase()}</span></p>
            <p className="text-sm">From: <b>{o.from_name || '-'}</b> · Paid {money(o.gross_cents)}{o.creator_name ? ` · code from ${o.creator_name} (they get ${money(o.creator_cents)})` : ''}</p>
            <p className="text-sm">Mail to: <b>{o.ship?.name || o.buyer_name || '-'}</b>, {[a.line1, a.line2, a.city, a.state, a.postal_code].filter(Boolean).join(', ') || 'no address'}</p>
            <p className="text-sm">Email: {o.buyer_email || '-'} · Page: usinit.com/honor/{o.card_code}{o.tracking ? ` · Tracking ${o.tracking}` : ''}</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {o.status === 'paid' && <button type="button" className="btn-outline py-2" onClick={() => setStatus(o, 'printed')}>Printed</button>}
              {(o.status === 'paid' || o.status === 'printed') && <button type="button" className="btn-black py-2" onClick={() => setStatus(o, 'shipped')}>Shipped</button>}
              {o.status !== 'refunded' && <button type="button" className="btn-outline py-2" onClick={() => setStatus(o, 'refunded')}>Refunded</button>}
            </div>
          </div>
        )
      })}
    </div>
  )
}

// Hidden "In honor of" cards. Each card gets a random code; its page lives at /honor/<code>.
export default function AdminTribute() {
  return <div className="space-y-4"><CardOrders /><TributeCards /></div>
}

function TributeCards() {
  const [rows, setRows] = useState(undefined)
  const [f, setF] = useState({ occasion: 'birthday', wording: 'blessings', honoree: '', message: '', from: '', scans: 10, test: false })
  const [msg, setMsg] = useState(null)
  async function load() { const { data, error } = await supabase.rpc('admin_tribute_list'); if (error) setMsg(error.message); setRows(data || []) }
  useEffect(() => { load() }, [])
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  async function add(e) {
    e.preventDefault(); setMsg(null)
    const { data, error } = await supabase.rpc('admin_add_tribute', { p_occasion: f.occasion, p_wording: f.wording, p_honoree: f.honoree, p_message: f.message, p_from: f.from, p_scans: Number(f.scans) || 0, p_test: f.test })
    if (error) return setMsg(error.message)
    setMsg(`Card made. Code ${data}. Link: ${SITE}/honor/${data}`)
    setF({ ...f, honoree: '', message: '', from: '' }); load()
  }
  async function toggle(r) { await supabase.rpc('admin_set_tribute_active', { p_id: r.id, p_active: !r.active }); load() }
  const copy = (t) => navigator.clipboard?.writeText(t).then(() => setMsg('Link copied.'))
  return (
    <div className="card space-y-3">
      <h2 className="h2">Tribute cards (hidden)</h2>
      <p className="muted text-sm">Nothing links to these pages and search engines are told to skip them. Each card has its own random link. The scan count shown is the real count.</p>
      <form onSubmit={add} className="space-y-2">
        <div className="flex gap-2">
          <select className="input flex-1" value={f.occasion} onChange={set('occasion')}>{OCCASIONS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select>
          <select className="input flex-1" value={f.wording} onChange={set('wording')}><option value="blessings">blessings</option><option value="good energy">good energy</option></select>
        </div>
        <input className="input w-full" placeholder="In honor of (name)" value={f.honoree} onChange={set('honoree')} />
        <textarea className="input w-full" rows={3} placeholder="Card message" value={f.message} onChange={set('message')} />
        <div className="flex gap-2">
          <input className="input flex-1" placeholder="From (giver name)" value={f.from} onChange={set('from')} />
          <input className="input w-28" type="number" min="0" placeholder="Scans" value={f.scans} onChange={set('scans')} />
        </div>
        <label className="flex items-center gap-2 text-sm"><input type="checkbox" checked={f.test} onChange={set('test')} /> Test card (shows a red TEST label)</label>
        <button className="btn-black" disabled={!f.honoree.trim()}>Make card</button>
      </form>
      {msg && <p className="break-all text-sm font-bold">{msg}</p>}
      {rows === undefined ? <p className="muted">Loading…</p> : rows.length === 0 ? <p className="muted text-sm">None yet.</p> : rows.map((r) => {
        const link = `${SITE}/honor/${r.code}`
        return (
          <div key={r.id} className="rounded-xl border-2 border-neutral-300 p-3 dark:border-neutral-600">
            <p className="font-extrabold">{r.honoree} <span className="muted text-sm">({r.occasion}, {r.wording}){r.is_test ? ' TEST' : ''}{r.active ? '' : ' OFF'}</span></p>
            <p className="text-sm">From: <b>{r.from_name || '-'}</b> · Scans: <b>{r.scans_delivered}</b> of <b>{r.scans_funded}</b></p>
            <p className="mt-1 break-all text-sm">{link}</p>
            <div className="mt-2 flex gap-2">
              <button type="button" className="btn-outline py-2" onClick={() => copy(link)}>Copy link</button>
              <button type="button" className="btn-outline py-2" onClick={() => toggle(r)}>{r.active ? 'Turn off' : 'Turn on'}</button>
            </div>
          </div>
        )
      })}
    </div>
  )
}
