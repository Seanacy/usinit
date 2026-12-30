import { useEffect, useState } from 'react'
import { supabase, SUPABASE_URL, KEY as ANON_KEY } from '../lib/supabase'

// Local Impact Report: read the draft, send yourself a test, approve, then send. Nothing goes out without Approve.
export default function AdminReport() {
  const [d, setD] = useState(null)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const load = () => supabase.rpc('admin_report_overview').then(({ data }) => setD(data))
  useEffect(() => { load() }, [])
  if (!d) return null

  async function call(action, id) {
    setBusy(true); setMsg(null)
    const { data: s } = await supabase.auth.getSession()
    const res = await fetch(`${SUPABASE_URL}/functions/v1/report-mailer`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: `Bearer ${s?.session?.access_token}` },
      body: JSON.stringify({ action, id }),
    })
    const j = await res.json().catch(() => ({}))
    setBusy(false)
    if (!res.ok) { setMsg(j.error || 'Something went wrong.'); return }
    setMsg(action === 'send_test' ? `Test sent to ${j.to}` : `Sent to ${j.sent} ${j.sent === 1 ? 'person' : 'people'}${j.failed ? ` (${j.failed} failed)` : ''}`)
    load()
  }
  async function approve(id) {
    setBusy(true)
    await supabase.rpc('admin_report_approve', { p_id: id })
    setBusy(false); load()
  }
  async function skip(id) {
    setBusy(true)
    await supabase.rpc('admin_report_skip', { p_id: id })
    setBusy(false); load()
  }

  const issue = d.issues?.[0]
  const k = d.by_kind || {}
  const preview = issue ? issue.html.replace('{{CTA}}', '<i>(Each reader sees a next step for their type)</i>').replaceAll('{{UNSUB}}', '#') : ''
  return (
    <div className="card space-y-3">
      <p className="font-extrabold">Local Impact Report: {d.subscribers} {d.subscribers === 1 ? 'reader' : 'readers'}</p>
      <p className="muted text-sm">Residents {k.resident || 0} · Businesses {k.business || 0} · Nonprofits {k.nonprofit || 0}{k.not_said ? ` · Not said ${k.not_said}` : ''}. A new draft appears every two weeks. Nothing is sent until you approve it.</p>
      {!issue && <p className="muted text-sm">No draft yet. The first one appears within 15 minutes.</p>}
      {issue && (<>
        <p className="font-bold">{issue.subject} <span className="muted font-normal">· {issue.status}{issue.status === 'sent' ? ` to ${issue.sent_count}` : ''}</span></p>
        <iframe title="Report preview" srcDoc={preview} className="h-96 w-full rounded-xl border border-neutral-200 bg-white" />
        {issue.status === 'draft' && (
          <div className="grid gap-2 sm:grid-cols-3">
            <button className="btn-outline py-2" disabled={busy} onClick={() => call('send_test', issue.id)}>Email me a test</button>
            <button className="btn-orange py-2" disabled={busy} onClick={() => approve(issue.id)}>Approve</button>
            <button className="btn-outline py-2" disabled={busy} onClick={() => skip(issue.id)}>Skip this one</button>
          </div>
        )}
        {issue.status === 'approved' && (
          <div className="grid gap-2 sm:grid-cols-2">
            <button className="btn-orange py-2" disabled={busy || d.subscribers === 0}
              onClick={() => { if (window.confirm(`Send to ${d.subscribers} ${d.subscribers === 1 ? 'reader' : 'readers'} now?`)) call('send', issue.id) }}>
              Send to {d.subscribers} {d.subscribers === 1 ? 'reader' : 'readers'}
            </button>
            <button className="btn-outline py-2" disabled={busy} onClick={() => skip(issue.id)}>Skip this one</button>
          </div>
        )}
      </>)}
      {msg && <p className="text-sm font-bold">{msg}</p>}
    </div>
  )
}
