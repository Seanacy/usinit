import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const SITE = 'https://usinit.com'

// Business associations that bring shops in together. Each gets one link; shops that sign up through it are counted here.
export default function AdminAssociations() {
  const [rows, setRows] = useState(undefined)
  const [name, setName] = useState('')
  const [msg, setMsg] = useState(null)
  async function load() { const { data, error } = await supabase.rpc('admin_association_summary'); if (error) setMsg(error.message); setRows(data || []) }
  useEffect(() => { load() }, [])
  async function add(e) {
    e.preventDefault(); setMsg(null)
    const { error } = await supabase.rpc('admin_add_association', { p_name: name })
    if (error) return setMsg(error.message)
    setName(''); load()
  }
  const copy = (t) => navigator.clipboard?.writeText(t).then(() => setMsg('Link copied.'))
  return (
    <div className="card space-y-3">
      <h2 className="h2">Business associations</h2>
      <p className="muted text-sm">Give each association its own link. Shops that sign up through it are counted here. Goal: 10 shops from one association. No discount and no revenue share.</p>
      <form onSubmit={add} className="flex gap-2">
        <input className="input flex-1" placeholder="Association name" value={name} onChange={(e) => setName(e.target.value)} />
        <button className="btn-black" disabled={!name.trim()}>Add</button>
      </form>
      {msg && <p className="text-sm font-bold">{msg}</p>}
      {rows === undefined ? <p className="muted">Loading…</p> : rows.length === 0 ? <p className="muted text-sm">None yet.</p> : rows.map((a) => {
        const link = `${SITE}/advertise?assoc=${a.code}`
        return (
          <div key={a.code} className="rounded-xl border-2 border-neutral-300 p-3 dark:border-neutral-600">
            <p className="font-extrabold">{a.name} <span className="muted text-sm">({a.code})</span></p>
            <p className="text-sm">Signed up: <b>{a.signed_up}</b> of 10 · Approved: <b>{a.approved}</b> · Added ad money: <b>{a.funded}</b> · Ads scanned: <b>{a.with_paid_scans}</b></p>
            <p className="mt-1 break-all text-sm">{link}</p>
            <button type="button" className="btn-outline mt-2 py-2" onClick={() => copy(link)}>Copy link</button>
          </div>
        )
      })}
    </div>
  )
}
