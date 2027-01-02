import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const SITE = 'https://usinit.com'
const OCCASIONS = [
  ['birthday', 'Birthday'], ['mothers_day', "Mother's Day"], ['christmas', 'Christmas / holidays'], ['wedding', 'Wedding'],
  ['baby', 'New baby'], ['anniversary', 'Anniversary'], ['fathers_day', "Father's Day"], ['graduation', 'Graduation'],
  ['thank_you', 'Thank you / teachers'], ['funeral', 'Funeral / sympathy'], ['get_well', 'Get well'], ['other', 'Other'],
]

// Hidden "In honor of" cards. Each card gets a random code; its page lives at /honor/<code>.
export default function AdminTribute() {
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
