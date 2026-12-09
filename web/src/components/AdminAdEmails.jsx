import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'
import { Notice, Spinner } from './Layout'

// Admin: saved ad emails to local groups. See each one exactly as it will look, add missing emails, send one at a time.
export default function AdminAdEmails() {
  const [list, setList] = useState(null)
  const [open, setOpen] = useState(null)
  const [msg, setMsg] = useState(null)
  const load = () => supabase.rpc('admin_ad_email_drafts').then(({ data, error }) => { if (error) setMsg({ kind: 'error', text: error.message }); setList(data || []) })
  useEffect(() => { load() }, [])
  if (!list) return <Spinner />
  const sent = list.filter((d) => d.status === 'sent').length
  const missing = list.filter((d) => !d.to_email).length
  return (
    <div className="space-y-4">
      <div className="card space-y-1">
        <h2 className="h2">Ad emails</h2>
        <p>{list.length} saved · {sent} sent · {missing} missing an email</p>
        <p className="muted text-sm">Tap one to see it exactly as they will. Nothing sends until you tap Send.</p>
      </div>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      {list.map((d) => <Row key={d.key} d={d} open={open === d.key} onOpen={() => setOpen(open === d.key ? null : d.key)} reload={load} setMsg={setMsg} />)}
    </div>
  )
}

function Row({ d, open, onOpen, reload, setMsg }) {
  const [to, setTo] = useState(d.to_email || '')
  const [pv, setPv] = useState(null)
  const [busy, setBusy] = useState(false)
  useEffect(() => {
    if (open && !pv) supabase.functions.invoke('ad-emails', { body: { action: 'preview', key: d.key } }).then(({ data, error }) => setPv(error ? { error: error.message } : data))
  }, [open])
  async function saveTo() {
    const { error } = await supabase.rpc('admin_ad_email_set', { p_key: d.key, p_to: to, p_parts: null })
    setMsg(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: `Saved the email for ${d.parts.hello}.` }); reload()
  }
  async function send() {
    if (!window.confirm(`Send this email to ${d.to_email}?`)) return
    setBusy(true)
    const { data, error } = await supabase.functions.invoke('ad-emails', { body: { action: 'send', key: d.key } })
    setBusy(false)
    setMsg(error || data?.error ? { kind: 'error', text: data?.error || error.message } : { kind: 'ok', text: `Sent to ${d.to_email}.` }); reload()
  }
  return (
    <div className="card space-y-2">
      <button className="flex w-full items-center justify-between text-left" onClick={onOpen}>
        <div><p className="font-extrabold">{d.sort}. {d.parts.hello}</p><p className="muted text-sm">{d.to_email || 'No email yet'} · {d.status === 'sent' ? `Sent ${new Date(d.sent_at).toLocaleString()}` : 'Draft'}</p></div>
        <span className="text-xl">{open ? '▴' : '▾'}</span>
      </button>
      {open && (
        <div className="space-y-3">
          {d.status !== 'sent' && (
            <div className="flex gap-2"><input className="input" type="email" placeholder="Their email" value={to} onChange={(e) => setTo(e.target.value)} /><button className="btn-black shrink-0" onClick={saveTo}>Save</button></div>
          )}
          <p className="text-sm"><b>Subject:</b> {d.subject} · <b>Preview line:</b> {d.parts.preview}</p>
          {!pv ? <Spinner /> : pv.error ? <Notice kind="error">{pv.error}</Notice> : <iframe title={d.key} srcDoc={pv.html} className="h-[900px] w-full rounded-xl border border-neutral-200 bg-white" />}
          {d.status !== 'sent' && <button className="btn-orange w-full py-3" disabled={!d.to_email || busy} onClick={send}>{busy ? 'Sending…' : d.to_email ? `Send to ${d.to_email}` : 'Add their email to send'}</button>}
        </div>
      )}
    </div>
  )
}
