import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Notice, Spinner } from './Layout'
import { KindnessCard } from './KindnessParts'
import { DEFAULT_CARD_TEXT, kindUrl } from '../lib/kindness'

const DEFAULT_CARD = { card_text: DEFAULT_CARD_TEXT, card_font: 0, card_color: '#111111', scan_font: 0, scan_color: '#E85D04', url_color: '#444444', qr_color: '#111111' }

// Admin: make printed claim codes, see every kindness page, hide a message or photo, reset a card sentence.
export default function AdminKindness() {
  const [rows, setRows] = useState(null)
  const [n, setN] = useState(4)
  const [msg, setMsg] = useState(null)
  const [printing, setPrinting] = useState(null)
  const load = () => supabase.rpc('admin_kindness_list').then(({ data }) => setRows(data || []))
  useEffect(() => { load() }, [])
  async function run(fn, args, ok) {
    setMsg(null)
    const { error } = await supabase.rpc(fn, args)
    setMsg(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: ok }); load()
  }
  if (printing) return <ClaimSheet rows={printing} onBack={() => setPrinting(null)} />
  if (!rows) return <Spinner />
  const open = rows.filter((r) => r.status === 'open')
  const claimed = rows.filter((r) => r.status === 'claimed')
  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <h2 className="h2">Kindness cards</h2>
        <p>Make printed codes to hand out. The first person to scan one claims it. Hosts can also sign up on their own at usinit.com/host and make their own code.</p>
        <p className="font-bold">{open.length} open · {claimed.length} claimed · {claimed.reduce((a, r) => a + (r.scans || 0), 0)} scans</p>
        <div className="flex gap-2">
          <input className="input w-24 text-lg" type="number" min={1} max={50} value={n} onChange={(e) => setN(Number(e.target.value))} />
          <button type="button" className="btn-orange flex-1 py-3" onClick={() => run('admin_make_kindness_codes', { p_n: n }, `Made ${n}.`)}>Make {n} {n === 1 ? 'code' : 'codes'}</button>
        </div>
        {open.length > 0 && <button type="button" className="btn-black w-full py-3" onClick={() => setPrinting(open)}>🖨️ Print all {open.length} open codes</button>}
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      </div>
      <HouseMessages />
      {claimed.map((r) => (
        <div key={r.id} className="card space-y-2">
          <p className="text-lg font-extrabold">{r.business || 'No name'} <span className="muted text-sm font-normal">· {r.code}</span></p>
          <p className="text-sm">{r.host_name || 'No name'} · {r.email || 'no email'} · {r.scans} scans</p>
          <p className={r.hidden ? 'line-through opacity-60' : ''}>{'\u201C'}{r.message}{'\u201D'}{r.said_by ? ` ${r.said_by}` : ''}</p>
          {Array.isArray(r.links) && r.links.length > 0 && <p className="break-all text-sm text-neutral-500">Links: {r.links.map((l) => `${l.t} → ${l.u}`).join('  |  ')}</p>}
          <p className="text-sm">Card sentence: <b>{r.card_text}</b></p>
          {r.photo && <img src={r.photo} alt="" className={`h-24 rounded-lg object-cover ${r.photo_hidden ? 'opacity-30' : ''}`} />}
          <div className="flex flex-wrap gap-2">
            <button type="button" className={r.hidden ? 'btn-orange py-2' : 'btn-outline py-2'} onClick={() => run('admin_kindness_set', { p_id: r.id, p_hidden: !r.hidden, p_photo_hidden: r.photo_hidden }, r.hidden ? 'Message is showing again.' : 'Message hidden. People see the default message.')}>{r.hidden ? 'Show message again' : 'Hide message'}</button>
            {r.photo && <button type="button" className={r.photo_hidden ? 'btn-orange py-2' : 'btn-outline py-2'} onClick={() => run('admin_kindness_set', { p_id: r.id, p_hidden: r.hidden, p_photo_hidden: !r.photo_hidden }, r.photo_hidden ? 'Photo is showing again.' : 'Photo hidden.')}>{r.photo_hidden ? 'Show photo again' : 'Hide photo'}</button>}
            {r.card_text !== DEFAULT_CARD_TEXT && <button type="button" className="btn-outline py-2" onClick={() => run('admin_kindness_reset_card', { p_id: r.id }, 'Card sentence reset.')}>Reset card sentence</button>}
            <a className="btn-outline py-2" href={`/k/${r.code}`} target="_blank" rel="noreferrer">Open page</a>
          </div>
        </div>
      ))}
      {open.map((r) => (
        <div key={r.id} className="card flex items-center justify-between gap-2">
          <p className="font-bold">Open code {r.label} · {r.code}</p>
          <button type="button" className="btn-black py-2" onClick={() => setPrinting([r])}>🖨️ Print</button>
        </div>
      ))}
    </div>
  )
}

// Printed claim codes: the default card, 4 per sheet. Cut along the dashed lines.
function ClaimSheet({ rows, onBack }) {
  return (
    <div>
      <div className="no-print mx-auto mb-4 grid max-w-md grid-cols-2 gap-2 px-4">
        <button type="button" className="btn-outline py-3" onClick={onBack}>← Back</button>
        <button type="button" className="btn-orange py-3" onClick={() => window.print()}>Print</button>
      </div>
      <style>{'@page { size: letter; margin: 0.4in } * { -webkit-print-color-adjust: exact; print-color-adjust: exact }'}</style>
      <div className="mx-auto grid justify-center gap-4" style={{ gridTemplateColumns: 'repeat(2, 3.6in)' }}>
        {rows.map((r) => <KindnessCard key={r.id} d={DEFAULT_CARD} code={r.code} size="s" inches footer={`Kindness ${r.label} · ${r.code}`} />)}
      </div>
      <p className="no-print mt-4 text-center text-sm muted">Tip: {kindUrl('CODE')} is what each QR opens.</p>
    </div>
  )
}

// Us In It's own messages. They show first on every other scan; viewers swipe to the Host's message.
function HouseMessages() {
  const [rows, setRows] = useState(null)
  const [text, setText] = useState('')
  const [by, setBy] = useState('Us In It')
  const [err, setErr] = useState(null)
  const load = () => supabase.from('kindness_house_messages').select('*').order('created_at').then(({ data }) => setRows(data || []))
  useEffect(() => { load() }, [])
  async function save(id, message, said_by, active) {
    setErr(null)
    const { error } = await supabase.rpc('admin_house_msg_save', { p_id: id, p_message: message, p_said_by: said_by, p_active: active })
    if (error) return setErr(error.message)
    if (!id) setText('')
    load()
  }
  async function del(id) {
    if (!window.confirm('Delete this message?')) return
    const { error } = await supabase.rpc('admin_house_msg_delete', { p_id: id })
    if (error) setErr(error.message); load()
  }
  if (!rows) return null
  return (
    <div className="card space-y-3">
      <h2 className="h2">Us In It messages</h2>
      <p>These show first on every other scan. Viewers swipe left to see the Host's message. If you have several, one is picked at random.</p>
      {rows.map((m) => (
        <div key={m.id} className="space-y-1 rounded-xl border border-neutral-300 p-3 dark:border-neutral-600">
          <p className={m.active ? '' : 'line-through opacity-60'}>{'\u201C'}{m.message}{'\u201D'} <span className="muted text-sm">{m.said_by}</span></p>
          <div className="flex gap-2">
            <button type="button" className="btn-outline py-1 text-sm" onClick={() => save(m.id, m.message, m.said_by, !m.active)}>{m.active ? 'Turn off' : 'Turn on'}</button>
            <button type="button" className="btn-outline py-1 text-sm" onClick={() => del(m.id)}>Delete</button>
          </div>
        </div>
      ))}
      <label className="block"><span className="label">New message <span className="muted font-normal">({text.length}/120)</span></span>
        <textarea rows={2} className="input text-lg" maxLength={120} value={text} onChange={(e) => setText(e.target.value)} /></label>
      <label className="block"><span className="label">Who said it</span>
        <input className="input" maxLength={30} value={by} onChange={(e) => setBy(e.target.value)} /></label>
      {err && <Notice kind="error">{err}</Notice>}
      <button type="button" className="btn-orange w-full py-3" disabled={!text.trim()} onClick={() => save(null, text, by, true)}>Add message</button>
    </div>
  )
}
