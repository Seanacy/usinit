import { useEffect, useState } from 'react'
import QRCode from 'qrcode'
import { supabase, uploadPhoto, useSession } from '../lib/supabase'
import { Notice, Spinner } from './Layout'
import { KIND_BASE, shrinkPhoto } from '../lib/kindness'

export const doseUrl = (code) => `${KIND_BASE}/dose/${code}`
const blank = { id: null, name: '', photo: '', message: '', social: '' }

// Admin: add Daily Dose Hosts, approve their messages, turn them off, see their numbers, get their link and QR.
export default function AdminDose() {
  const session = useSession()
  const [rows, setRows] = useState(null)
  const [f, setF] = useState(blank)
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const load = () => supabase.rpc('admin_dose_list').then(({ data, error }) => { if (error) setMsg({ kind: 'error', text: error.message }); setRows(data || []) })
  useEffect(() => { load() }, [])

  async function pickPhoto(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setBusy(true); setMsg(null)
    try { setF((x) => ({ ...x, photo: '' })); const url = await uploadPhoto(await shrinkPhoto(file, 600), session.user.id); setF((x) => ({ ...x, photo: url })) }
    catch (err) { setMsg({ kind: 'error', text: err.message }) }
    setBusy(false)
  }
  async function save() {
    setBusy(true); setMsg(null)
    const { data, error } = await supabase.rpc('admin_dose_save', { p_id: f.id, p_name: f.name, p_photo: f.photo, p_message: f.message, p_social: f.social })
    setBusy(false)
    if (error) return setMsg({ kind: 'error', text: error.message })
    setMsg({ kind: 'ok', text: f.id ? 'Saved. Tap Approve on the Host to show it again.' : `Added with code ${data.code}. Tap Approve on the Host below to make it live.` })
    setF(blank); load()
  }
  async function set(r, approved, active, ok) {
    setMsg(null)
    const { error } = await supabase.rpc('admin_dose_set', { p_id: r.id, p_approved: approved, p_active: active })
    setMsg(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: ok }); load()
  }

  async function hideBg(r, hidden) {
    setMsg(null)
    const { error } = await supabase.rpc('admin_dose_hide_bg', { p_id: r.id, p_hidden: hidden })
    setMsg(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: hidden ? `${r.name}: background picture hidden.` : `${r.name}: background picture shows again.` }); load()
  }

  async function decide(m, ok, text) {
    setMsg(null)
    const { error } = await supabase.rpc('admin_dose_decide', { p_msg: m.id, p_ok: ok })
    setMsg(error ? { kind: 'error', text: error.message } : { kind: 'ok', text }); load()
  }

  if (!rows || !session) return <Spinner />
  const waiting = rows.filter((r) => r.pending || (r.active && !r.approved)).length
  const live = rows.filter((r) => r.approved && r.active).length
  return (
    <div className="space-y-4">
      <div className="card space-y-3">
        <h2 className="h2">{f.id ? 'Change Host' : 'Add a Daily Dose Host'}</h2>
        <p className="text-sm">Hosts are people or pages online who share kind messages. People can also sign up themselves from the CREATE? corner. Nothing shows until you tap Approve. There is no public page for this. It only opens from a Host's own link or QR.</p>
        <label className="label">Host name</label>
        <input className="input" maxLength={40} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Their name or page name" />
        <label className="label">Photo</label>
        <div className="flex items-center gap-3">
          {f.photo ? <img src={f.photo} alt="" className="h-16 w-16 rounded-full object-cover" /> : <div className="h-16 w-16 rounded-full bg-neutral-200 dark:bg-neutral-800" />}
          <label className="btn-outline cursor-pointer py-2">{busy ? 'Uploading…' : f.photo ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" className="hidden" onChange={pickPhoto} /></label>
          {f.photo && <button type="button" className="text-sm underline" onClick={() => setF({ ...f, photo: '' })}>Remove</button>}
        </div>
        <label className="label">Kind message ({120 - f.message.length} letters left)</label>
        <textarea className="input" rows={3} maxLength={120} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="Example: You are doing better than you think." />
        <label className="label">Social link (for the Follow button)</label>
        <input className="input" inputMode="url" value={f.social} onChange={(e) => setF({ ...f, social: e.target.value })} placeholder="https://instagram.com/theirname" />
        <div className="flex gap-2">
          <button type="button" className="btn-orange flex-1 py-3" disabled={busy} onClick={save}>{f.id ? 'Save changes' : 'Add Host'}</button>
          {f.id && <button type="button" className="btn-outline py-3" onClick={() => setF(blank)}>Cancel</button>}
        </div>
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      </div>

      {waiting > 0 && <Notice kind="ok">{waiting} {waiting === 1 ? 'message is' : 'messages are'} waiting for your OK. They are at the top.</Notice>}
      <p className="font-bold">{rows.length} Hosts · {live} live · {rows.reduce((a, r) => a + (r.brought_in || 0), 0)} scans brought in</p>
      <p className="muted text-sm">Us In It's own kind messages fill in after the Hosts. Change those in the Kindness cards tab.</p>

      {rows.map((r) => <HostRow key={r.id} r={r} hideBg={hideBg} onEdit={() => { setF({ id: r.id, name: r.name, photo: r.photo_url || '', message: r.message, social: r.social_url || '' }); window.scrollTo(0, 0) }} set={set} decide={decide} />)}
    </div>
  )
}

function HostRow({ r, onEdit, set, decide, hideBg }) {
  const [qr, setQr] = useState(null)
  const [copied, setCopied] = useState(false)
  const url = doseUrl(r.code)
  useEffect(() => { QRCode.toDataURL(url, { width: 600, margin: 2 }).then(setQr) }, [url])
  const status = !r.active ? ['Off', 'bg-neutral-300 text-black'] : r.approved ? ['Live', 'bg-green-600 text-white'] : ['Waiting for your OK', 'bg-yellow-300 text-black']
  const copy = () => { navigator.clipboard?.writeText(url).then(() => { setCopied(true); setTimeout(() => setCopied(false), 1500) }) }
  return (
    <div className="card space-y-3">
      <div className="flex items-center gap-3">
        {r.photo_url ? <img src={r.photo_url} alt="" className="h-12 w-12 rounded-full object-cover" /> : <div className="flex h-12 w-12 items-center justify-center rounded-full bg-neutral-200 font-bold dark:bg-neutral-800">{r.name.slice(0, 1)}</div>}
        <div className="min-w-0 flex-1">
          <p className="truncate text-lg font-extrabold">{r.name} <span className="muted text-sm font-normal">· {r.code}</span></p>
          <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${status[1]}`}>{status[0]}</span>
        </div>
      </div>
      {r.owner_email && <p className="text-sm text-neutral-500">Signed up by: {r.owner_email}</p>}
      <p className="text-lg">{'\u201C'}{r.message}{'\u201D'}</p>
      {r.pending && (
        <div className="space-y-2 rounded-xl border-2 border-yellow-400 bg-yellow-50 p-3 text-black">
          <p className="text-sm font-bold">{r.approved ? 'New message waiting for your OK (old one keeps showing)' : 'First message waiting for your OK'}</p>
          <div className="flex items-center gap-3">
            {r.pending.photo_url && <img src={r.pending.photo_url} alt="" className="h-12 w-12 rounded-full object-cover" />}
            <p className="font-extrabold">{r.pending.name}</p>
          </div>
          <p className="text-lg">{'\u201C'}{r.pending.message}{'\u201D'}</p>
          {r.pending.social_url && <p className="break-all text-sm">Follow goes to: {r.pending.social_url}</p>}
          <div className="flex gap-2">
            <button type="button" className="btn-orange flex-1 py-2" onClick={() => decide(r.pending, true, `${r.name}: message approved and live.`)}>Approve message</button>
            <button type="button" className="btn-outline flex-1 py-2" onClick={() => decide(r.pending, false, 'Rejected. Their old message stays.')}>Reject</button>
          </div>
        </div>
      )}
      {r.social_url && <p className="break-all text-sm text-neutral-500">Follow goes to: {r.social_url}</p>}
      <div className="grid grid-cols-3 gap-2 text-center text-sm">
        <Stat n={r.brought_in} label="scans brought in" />
        <Stat n={r.views_used} label="views on other doses" />
        <Stat n={r.views_left} label="views left to use" />
        <Stat n={r.own_views} label="views on own dose" />
        <Stat n={r.follows} label="follow taps" />
        <Stat n={r.scans_today} label="scans today" />
        <Stat n={r.likes} label="👍 liked" />
        <Stat n={r.loves} label="👍👍 really liked" />
      </div>
      <div className="flex flex-wrap gap-2">
        {r.active && !r.approved && <button type="button" className="btn-orange py-2" onClick={() => set(r, true, true, `${r.name} is live.`)}>Approve</button>}
        {r.active && r.approved && <button type="button" className="btn-outline py-2" onClick={() => set(r, false, true, `${r.name} is hidden until you approve again.`)}>Unapprove</button>}
        <button type="button" className={r.active ? 'btn-outline py-2' : 'btn-orange py-2'} onClick={() => set(r, r.approved, !r.active, r.active ? `${r.name} is off. Their link and QR stop working.` : `${r.name} is back on.`)}>{r.active ? 'Turn off' : 'Turn on'}</button>
        <button type="button" className="btn-outline py-2" onClick={onEdit}>Change</button>
        {r.bg_url && <button type="button" className="btn-outline py-2" onClick={() => hideBg(r, !r.bg_hidden)}>{r.bg_hidden ? 'Show background picture' : 'Hide background picture'}</button>}
      </div>
      <div className="space-y-2 rounded-xl bg-neutral-50 p-3 dark:bg-neutral-900">
        <p className="text-sm font-bold">Their link and QR (both count the same)</p>
        <p className="break-all text-sm">{url}</p>
        <div className="flex flex-wrap gap-2">
          <button type="button" className="btn-black py-2" onClick={copy}>{copied ? 'Copied ✓' : 'Copy link'}</button>
          <a className="btn-outline py-2" href={`/dose/${r.code}?look=1`} target="_blank" rel="noreferrer">Open it</a>
          {qr && <a className="btn-outline py-2" href={qr} download={`daily-dose-${r.code}.png`}>Save QR</a>}
        </div>
        {qr && <img src={qr} alt={`QR for ${r.name}`} className="h-40 w-40 rounded-lg bg-white" />}
      </div>
    </div>
  )
}

function Stat({ n, label }) {
  return <div className="rounded-lg bg-neutral-100 p-2 dark:bg-neutral-800"><p className="text-xl font-extrabold">{n ?? 0}</p><p className="text-xs leading-tight">{label}</p></div>
}
