import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { money, supabase, useSession, SITE_URL } from '../lib/supabase'
import { Notice, Spinner } from '../components/Layout'
import AuthBox from '../components/AuthBox'
import Printables from '../components/Printables'

// Nonprofit partner page: /partner
// Partners sign up holders with their own starter codes and get half of Us In It's profit on those holders' scans.
const PERMS = [
  ['holders', 'See holders and scans'],
  ['codes', 'Make, print and replace codes'],
  ['money', 'See your share'],
  ['ad', 'Edit your free ad'],
  ['reports', 'Download grant reports'],
  ['staff', 'Manage staff'],
]
const TABS = [['holders', 'Holders'], ['codes', 'Codes'], ['money', 'Your share'], ['ad', 'Free ad'], ['reports', 'Report'], ['staff', 'Staff']]
const day = (d) => (d ? new Date(d).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' }) : '—')

export default function Partner() {
  const session = useSession()
  const [d, setD] = useState(null)
  const [tab, setTab] = useState(null)
  const load = async () => {
    await supabase.rpc('partner_accept_invite')
    const { data, error } = await supabase.rpc('partner_dashboard')
    setD(error ? { member: false, error: error.message } : data)
  }
  useEffect(() => { if (session) load() }, [session])

  if (session === undefined) return <Spinner />
  if (!session) return (
    <div className="mx-auto max-w-md px-4 py-8">
      <h1 className="h1">Nonprofit partners</h1>
      <p className="muted mt-2 mb-4">Sign up the people you serve as holders. Every scan of their code pays them, and half of Us In It's share on their scans goes to your nonprofit for a year.</p>
      <AuthBox title="Log in or make an account" intro="Staff added by your nonprofit: use the email they added." redirectPath="/partner" />
    </div>
  )
  if (!d) return <Spinner />
  if (!d.member) return <Apply onDone={load} />
  const p = d.partner
  if (p.status === 'pending') return <Box><h1 className="h1">{p.name}</h1><Notice>Thanks! We're reviewing your partner request. We'll email you when you're approved.</Notice></Box>
  if (p.status !== 'approved') return <Box><h1 className="h1">{p.name}</h1><Notice kind="error">This partner account is {p.status}. Email team@usinit.com with questions.</Notice></Box>

  const allowed = TABS.filter(([k]) => d.me.perms[k])
  const cur = tab && d.me.perms[tab] ? tab : allowed[0]?.[0]
  return (
    <div className="mx-auto max-w-3xl px-4 py-8">
      <h1 className="h1">{p.name}</h1>
      <p className="muted mt-1">Partner page · You're {d.me.role === 'owner' ? 'the owner' : 'staff'} ({d.me.email})</p>
      {!p.w9 && d.me.role === 'owner' && <div className="mt-3"><Notice>Before we can pay your share, we need your W-9. Email it to team@usinit.com.</Notice></div>}
      <div className="no-print mt-5 flex flex-wrap gap-2">
        {allowed.map(([k, label]) => (
          <button key={k} onClick={() => setTab(k)} className={`rounded-xl px-4 py-2 font-extrabold ${cur === k ? 'bg-orange text-ink' : 'bg-neutral-100 dark:bg-neutral-800'}`}>{label}</button>
        ))}
      </div>
      <div className="mt-5">
        {cur === 'holders' && <Holders d={d} reload={load} />}
        {cur === 'codes' && <Codes d={d} reload={load} />}
        {cur === 'money' && <Money d={d} />}
        {cur === 'ad' && <Ad d={d} reload={load} />}
        {cur === 'reports' && <Report />}
        {cur === 'staff' && <Staff d={d} reload={load} />}
        {!cur && <Notice>Your account has no permissions yet. Ask the owner to turn some on.</Notice>}
      </div>
    </div>
  )
}

const Box = ({ children }) => <div className="mx-auto max-w-md space-y-4 px-4 py-8">{children}</div>

function Apply({ onDone }) {
  const [f, setF] = useState({ name: '', ein: '', contact: '', phone: '', website: '', agree: false })
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  async function submit(e) {
    e.preventDefault(); setErr(null); setBusy(true)
    const { error } = await supabase.rpc('partner_apply', { p_name: f.name, p_ein: f.ein, p_contact: f.contact, p_phone: f.phone, p_website: f.website, p_agree: f.agree })
    setBusy(false)
    if (error) setErr(error.message); else onDone()
  }
  return (
    <Box>
      <h1 className="h1">Become a partner</h1>
      <div className="card space-y-2 text-sm">
        <p className="font-bold">How it works</p>
        <p>1. You hand out Us In It starter codes to the people you serve.</p>
        <p>2. They claim a code and get paid for every scan.</p>
        <p>3. For 1 year per holder, half of Us In It's share on their scans goes to you. On a 50¢ scan, the holder gets 40¢ and you get 5¢.</p>
        <p>4. You get a free ad on the scan page: 20 views a month, plus 2 more for each holder with 25 or more paid scans, up to 60.</p>
        <p><Link to="/partners" className="font-bold underline">Read the full details</Link></p>
        <p className="muted">Staff added by a partner? Don't fill this out. Ask your owner to add your email, then come back to this page.</p>
      </div>
      <form className="card space-y-3" onSubmit={submit}>
        <input className="input" placeholder="Organization name" value={f.name} onChange={set('name')} required />
        <input className="input" placeholder="EIN (tax ID), if you have one" value={f.ein} onChange={set('ein')} />
        <input className="input" placeholder="Your name" value={f.contact} onChange={set('contact')} />
        <input className="input" placeholder="Phone" value={f.phone} onChange={set('phone')} />
        <input className="input" placeholder="Website" value={f.website} onChange={set('website')} />
        <label className="flex items-start gap-2 text-sm">
          <input type="checkbox" className="mt-1" checked={f.agree} onChange={set('agree')} />
          <span>I agree to the partner terms: Us In It pays our share only after we send a W-9; the share lasts 1 year per holder unless Us In It extends it; we never ask holders for their payment info or share their location; Us In It can pause a partner that breaks these terms.</span>
        </label>
        {err && <Notice kind="error">{err}</Notice>}
        <button className="btn-orange w-full py-3" disabled={busy}>{busy ? 'Sending…' : 'Send partner request'}</button>
      </form>
    </Box>
  )
}

function Holders({ d, reload }) {
  const [replace, setReplace] = useState(null)
  const list = d.holders || []
  if (replace) return <ReplaceCard h={replace} d={d} done={() => { setReplace(null); reload() }} />
  const week = list.reduce((s, h) => s + h.scans_week, 0)
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="card"><p className="muted text-sm">Holders</p><p className="text-2xl font-extrabold">{list.length}</p></div>
        <div className="card"><p className="muted text-sm">Scans this week</p><p className="text-2xl font-extrabold">{week}</p></div>
      </div>
      {list.length === 0 && <Notice>No holders yet. Make codes on the Codes tab and hand them out.</Notice>}
      {list.map((h) => (
        <div key={h.id} className="card space-y-1">
          <p className="text-lg font-extrabold">{h.name || 'Holder'} · #{h.code}</p>
          <p className="text-sm">{h.scans_week} scans this week · {h.scans_total} total · {h.paid_scans} paid</p>
          <p className="muted text-xs">Joined {day(h.started_at)} · your share runs until {day(h.ends_at)} · last scan {day(h.last_scan)}</p>
          {d.me.perms.codes && <button className="btn-outline mt-1 py-2 text-sm" onClick={() => setReplace(h)}>Lost card? Replace it</button>}
        </div>
      ))}
    </div>
  )
}

function ReplaceCard({ h, d, done }) {
  const open = (d.codes || []).filter((c) => c.status === 'open')
  const [code, setCode] = useState(open[0]?.code || '')
  const [msg, setMsg] = useState(null)
  async function go() {
    const { data, error } = await supabase.rpc('partner_replace_card', { p_holder: h.id, p_new_code: code })
    if (error) return setMsg({ kind: 'error', text: error.message })
    setMsg({ kind: 'ok', text: `Done. ${h.name || 'This holder'} is now #${data.new_code}. Their old code #${data.old_code} stopped working. Their earnings and history stay the same.` })
  }
  return (
    <div className="card space-y-3">
      <h2 className="h2">Replace {h.name || 'holder'}'s card</h2>
      <p>Their account, money and history stay the same. The old code #{h.code} stops working, and the new code becomes theirs.</p>
      {open.length === 0 ? <Notice kind="error">You have no open codes. Make one on the Codes tab first.</Notice> : (
        <select className="input" value={code} onChange={(e) => setCode(e.target.value)}>
          {open.map((c) => <option key={c.code} value={c.code}>#{c.code}</option>)}
        </select>
      )}
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      <div className="flex gap-2">
        {!msg?.kind && open.length > 0 && <button className="btn-orange flex-1 py-3" onClick={() => window.confirm(`Move ${h.name || 'this holder'} to #${code}? #${h.code} will stop working.`) && go()}>Move to the new code</button>}
        <button className="btn-black flex-1 py-3" onClick={done}>{msg?.kind === 'ok' ? 'Done' : 'Cancel'}</button>
      </div>
    </div>
  )
}

function Codes({ d, reload }) {
  const [n, setN] = useState(5)
  const [msg, setMsg] = useState(null)
  const [printing, setPrinting] = useState(null)
  const codes = d.codes || []
  const room = Math.max(0, d.partner.code_limit - (d.open_codes || 0))
  async function make() {
    setMsg(null)
    const { error } = await supabase.rpc('partner_make_codes', { p_n: n })
    setMsg(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: `Made ${n}.` }); reload()
  }
  async function voidIt(c) {
    if (!window.confirm(`Shut off #${c.code}? Nobody will be able to claim it.`)) return
    const { error } = await supabase.rpc('partner_void_code', { p_code: c.code })
    setMsg(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: `#${c.code} is shut off.` }); reload()
  }
  if (printing) return (
    <div>
      <button className="no-print btn-black mb-4 w-full py-3" onClick={() => setPrinting(null)}>← Back</button>
      <Printables holder={{ holder_code: printing.code, first_name: '' }} />
    </div>
  )
  const label = { open: '✅ Ready to hand out', reserved: '⏳ Being claimed', claimed: '🎉 Claimed', void: '⛔ Shut off' }
  return (
    <div className="space-y-3">
      <div className="card space-y-3">
        <h2 className="h2">Starter codes</h2>
        <p>You can have {d.partner.code_limit} open codes at a time. You have {d.open_codes || 0} open, so you can make {room} more. When someone claims one, you can make another.</p>
        <div className="flex gap-2">
          <input className="input w-24 text-lg" type="number" min={1} max={room || 1} value={n} onChange={(e) => setN(Number(e.target.value))} />
          <button className="btn-orange flex-1 py-3" disabled={room < 1} onClick={make}>Make {n} {n === 1 ? 'code' : 'codes'}</button>
        </div>
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      </div>
      {codes.map((c) => (
        <div key={c.code} className="card flex flex-wrap items-center justify-between gap-2">
          <div><p className="font-extrabold">#{c.code}</p><p className="text-sm">{label[c.status] || c.status}{c.claimed_at ? ` · ${day(c.claimed_at)}` : ''}</p></div>
          <div className="flex gap-2">
            {c.status === 'open' && <button className="btn-black py-2 text-sm" onClick={() => setPrinting(c)}>🖨️ Print</button>}
            {c.status === 'open' && <a className="btn-outline py-2 text-sm" href={`${SITE_URL}/claim/${c.code}`} target="_blank" rel="noreferrer">Claim page</a>}
            {(c.status === 'open' || c.status === 'reserved') && <button className="btn-outline py-2 text-sm" onClick={() => voidIt(c)}>Shut off</button>}
          </div>
        </div>
      ))}
    </div>
  )
}

function Money({ d }) {
  const m = d.money || {}
  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-3">
        <div className="card"><p className="muted text-sm">Earned so far</p><p className="text-2xl font-extrabold">{money(m.earned)}</p></div>
        <div className="card"><p className="muted text-sm">This month</p><p className="text-2xl font-extrabold">{money(m.this_month)}</p></div>
        <div className="card"><p className="muted text-sm">Paid to you</p><p className="text-2xl font-extrabold">{money(m.paid)}</p></div>
        <div className="card"><p className="muted text-sm">Waiting to be paid</p><p className="text-2xl font-extrabold">{money(m.balance)}</p></div>
      </div>
      <p className="text-sm">You get {d.partner.share_pct}% of Us In It's share on every paid scan of your holders, for {Math.round(d.partner.term_days / 365)} year per holder. On a 50¢ scan: 40¢ to the holder, 5¢ to you, 5¢ to Us In It. Payment fees are split the same way.</p>
      {!d.partner.w9 && <Notice>We need your W-9 before we can pay you. Email it to team@usinit.com.</Notice>}
      <div className="card">
        <h2 className="h2">Payments to you</h2>
        {(m.payouts || []).length === 0 ? <p className="muted">None yet.</p> : m.payouts.map((x, i) => <p key={i}>{day(x.at)} · {money(x.cents)}{x.note ? ` · ${x.note}` : ''}</p>)}
      </div>
    </div>
  )
}

function Ad({ d, reload }) {
  const a = d.ad || {}
  const [f, setF] = useState({ headline: a.headline || '', body: a.body || '', image: a.image_url || '', btext: a.button_text || '', burl: a.button_url || '' })
  const [msg, setMsg] = useState(null)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  async function save(submit) {
    const { error } = await supabase.rpc('partner_save_ad', { p_headline: f.headline, p_body: f.body, p_image: f.image, p_button_text: f.btext, p_button_url: f.burl, p_submit: submit })
    setMsg(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: submit ? 'Sent for review. We usually approve within a day.' : 'Saved.' }); reload()
  }
  const [v, setV] = useState(null)
  useEffect(() => { supabase.rpc('partner_my_ad_views').then(({ data }) => setV(data)) }, [])
  const status = { draft: 'Draft (not showing)', pending: 'Waiting for review', live: 'Live on the scan page', rejected: 'Needs changes', off: 'Off' }
  return (
    <div className="space-y-3">
      {v && (
        <div className="card space-y-2">
          <h2 className="h2">Free views this month</h2>
          <p className="text-3xl font-extrabold">{v.left} left <span className="text-base font-bold">of {v.allowance}</span></p>
          <div className="h-3 w-full overflow-hidden rounded-full bg-neutral-200 dark:bg-neutral-700"><div className="h-3 bg-orange" style={{ width: `${v.allowance ? Math.min(100, (v.used / v.allowance) * 100) : 0}%` }} /></div>
          <p className="text-sm">You start with {v.base} free views every month. You get {v.bonus} more for each of your holders who gets {v.min_scans} or more paid scans this month, up to {v.cap}. Right now {v.busy_holders} {v.busy_holders === 1 ? 'holder counts' : 'holders count'}.</p>
          {v.allowance < v.cap && <p className="text-sm font-bold">Next bonus: get one more holder to {v.min_scans} paid scans to unlock {v.bonus} more views.</p>}
          {v.fund_low && <Notice>Free ads are paused because the Community Fund is low. They start again when it's refilled.</Notice>}
          <p className="muted text-xs">Free views reset on the 1st of each month. Unused views don't carry over. Community Fund scans don't count toward the bonus.</p>
        </div>
      )}
      <div className="card space-y-3">
        <h2 className="h2">Your free ad</h2>
        <p>People who scan a holder's code may see it. Ask for volunteers, donations (like winter coats) or invite them to an event.</p>
        {a.status && <p className="font-bold">Status: {status[a.status] || a.status}{a.admin_note ? ` · ${a.admin_note}` : ''}</p>}
        <input className="input" maxLength={70} placeholder="Headline, like: Volunteer this Saturday" value={f.headline} onChange={set('headline')} />
        <textarea className="input" maxLength={240} rows={3} placeholder="Short message" value={f.body} onChange={set('body')} />
        <input className="input" placeholder="Picture link (optional)" value={f.image} onChange={set('image')} />
        <input className="input" maxLength={24} placeholder="Button words, like: Sign up" value={f.btext} onChange={set('btext')} />
        <input className="input" placeholder="Button link, starting with https://" value={f.burl} onChange={set('burl')} />
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
        <div className="flex gap-2">
          <button className="btn-black flex-1 py-3" onClick={() => save(false)}>Save draft</button>
          <button className="btn-orange flex-1 py-3" onClick={() => save(true)}>Send for review</button>
        </div>
        <p className="muted text-xs">Changing a live ad takes it down until it's approved again.</p>
      </div>
    </div>
  )
}

function Report() {
  const now = new Date()
  const [from, setFrom] = useState(`${now.getFullYear()}-01-01`)
  const [to, setTo] = useState(now.toISOString().slice(0, 10))
  const [r, setR] = useState(null)
  const [err, setErr] = useState(null)
  async function run() {
    setErr(null)
    const { data, error } = await supabase.rpc('partner_report', { p_from: from, p_to: to })
    if (error) setErr(error.message); else setR(data)
  }
  useEffect(() => { run() }, [])
  const tot = (k) => (r?.months || []).reduce((s, m) => s + Number(m[k] || 0), 0)
  return (
    <div className="space-y-3">
      <div className="no-print card space-y-3">
        <h2 className="h2">Grant report</h2>
        <p>Pick dates, then tap Print or save as PDF.</p>
        <div className="flex gap-2"><input className="input" type="date" value={from} onChange={(e) => setFrom(e.target.value)} /><input className="input" type="date" value={to} onChange={(e) => setTo(e.target.value)} /></div>
        <div className="flex gap-2"><button className="btn-black flex-1 py-3" onClick={run}>Update</button><button className="btn-orange flex-1 py-3" onClick={() => window.print()}>🖨️ Print or save as PDF</button></div>
        {err && <Notice kind="error">{err}</Notice>}
      </div>
      {r && (
        <div className="card space-y-2">
          <h2 className="h2">{r.partner}: Us In It report</h2>
          <p className="text-sm">{day(r.from)} to {day(r.to)} · Holders signed up: {r.holders_signed_up}</p>
          <table className="w-full text-left text-sm">
            <thead><tr><th>Month</th><th>Active holders</th><th>Scans</th><th>Paid scans</th><th>Paid to holders</th></tr></thead>
            <tbody>
              {r.months.map((m) => <tr key={m.month}><td>{m.month}</td><td>{m.holders_active}</td><td>{m.scans}</td><td>{m.paid_scans}</td><td>{money(m.paid_to_holders_cents)}</td></tr>)}
              <tr className="font-extrabold"><td>Total</td><td></td><td>{tot('scans')}</td><td>{tot('paid_scans')}</td><td>{money(tot('paid_to_holders_cents'))}</td></tr>
            </tbody>
          </table>
          <p className="muted text-xs">Scans are counted by Us In It. Each paid scan put money directly in the hands of a person you signed up.</p>
        </div>
      )}
    </div>
  )
}

function PermBoxes({ perms, setPerms, owner }) {
  return (
    <div className="grid gap-1 sm:grid-cols-2">
      {PERMS.filter(([k]) => owner || k !== 'staff').map(([k, label]) => (
        <label key={k} className="flex items-center gap-2 text-sm"><input type="checkbox" checked={!!perms[k]} onChange={(e) => setPerms({ ...perms, [k]: e.target.checked })} />{label}</label>
      ))}
    </div>
  )
}

function Staff({ d, reload }) {
  const owner = d.me.role === 'owner'
  const [f, setF] = useState({ email: '', name: '' })
  const [perms, setPerms] = useState({ holders: true, codes: true, reports: true })
  const [msg, setMsg] = useState(null)
  async function invite(e) {
    e.preventDefault()
    const { error } = await supabase.rpc('partner_invite_staff', { p_email: f.email, p_name: f.name, p_perms: perms })
    setMsg(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: `Added ${f.email}. We emailed them. They log in at usinit.com/partner with that email.` })
    if (!error) setF({ email: '', name: '' }); reload()
  }
  return (
    <div className="space-y-3">
      <form className="card space-y-3" onSubmit={invite}>
        <h2 className="h2">Add staff</h2>
        <input className="input" type="email" placeholder="Their email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required />
        <input className="input" placeholder="Their name" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} />
        <p className="font-bold">What they can do</p>
        <PermBoxes perms={perms} setPerms={setPerms} owner={owner} />
        {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
        <button className="btn-orange w-full py-3">Add staff</button>
      </form>
      {(d.staff || []).map((s) => <StaffRow key={s.id} s={s} owner={owner} reload={reload} />)}
      {d.me.role === 'owner' && <Alerts on={d.partner.alerts_on} reload={reload} />}
    </div>
  )
}

function StaffRow({ s, owner, reload }) {
  const [perms, setPerms] = useState(s.perms || {})
  const [msg, setMsg] = useState(null)
  if (s.role === 'owner') return <div className="card"><p className="font-extrabold">{s.name || s.email} · Owner</p><p className="text-sm">{s.email} · can do everything</p></div>
  async function save(remove) {
    if (remove && !window.confirm(`Remove ${s.email}?`)) return
    const { error } = await supabase.rpc('partner_set_staff', { p_id: s.id, p_perms: perms, p_remove: remove })
    setMsg(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: remove ? 'Removed.' : 'Saved.' }); reload()
  }
  return (
    <div className="card space-y-2">
      <p className="font-extrabold">{s.name || s.email}</p>
      <p className="text-sm">{s.email} · {s.joined ? 'Logged in' : 'Hasn\'t logged in yet'}</p>
      <PermBoxes perms={perms} setPerms={setPerms} owner={owner} />
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      <div className="flex gap-2"><button className="btn-black flex-1 py-2" onClick={() => save(false)}>Save</button><button className="btn-outline flex-1 py-2" onClick={() => save(true)}>Remove</button></div>
    </div>
  )
}

function Alerts({ on, reload }) {
  async function flip() { await supabase.rpc('partner_set_alerts', { p_on: !on }); reload() }
  return (
    <div className="card flex items-center justify-between gap-3">
      <div><p className="font-extrabold">Email alerts</p><p className="text-sm">An email when a holder claims one of your codes, plus a Monday summary.</p></div>
      <button className={on ? 'btn-orange py-2' : 'btn-outline py-2'} onClick={flip}>{on ? 'On' : 'Off'}</button>
    </div>
  )
}

export function PartnerLink() {
  return <Link to="/partner" className="font-bold underline">Nonprofit partners</Link>
}

// ================= Admin: Partners tab =================
export function AdminPartners() {
  const [list, setList] = useState(null)
  const [msg, setMsg] = useState(null)
  const load = () => supabase.rpc('admin_partners').then(({ data, error }) => { if (error) setMsg({ kind: 'error', text: error.message }); setList(data || []) })
  useEffect(() => { load() }, [])
  async function run(fn, args, ok) {
    setMsg(null)
    const { error } = await supabase.rpc(fn, args)
    setMsg(error ? { kind: 'error', text: error.message } : { kind: 'ok', text: ok }); load()
  }
  if (!list) return <Spinner />
  return (
    <div className="space-y-4">
      <div className="card"><h2 className="h2">Nonprofit partners</h2><p>Approve partners, mark W-9s, pay their share, and approve their free ad. Partners sign up at usinit.com/partner.</p></div>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      {list.length === 0 && <p className="muted">No partner requests yet.</p>}
      {list.map((p) => (
        <div key={p.id} className="card space-y-2">
          <p className="text-lg font-extrabold">{p.name} · {p.status}</p>
          <p className="text-sm">{p.contact || '—'} · {p.email} · {p.phone || '—'} · EIN {p.ein || '—'}{p.website ? ` · ${p.website}` : ''}</p>
          <p className="text-sm">{p.holders} holders · {p.open_codes}/{p.code_limit} open codes · share waiting {money(p.balance)} · W-9 {p.w9 ? '✅' : '❌'}</p>
          <div className="flex flex-wrap gap-2">
            {p.status !== 'approved' && <button className="btn-orange py-2" onClick={() => run('admin_partner_set', { p_id: p.id, p_field: 'status', p_value: 'approved' }, 'Approved.')}>Approve</button>}
            {p.status === 'approved' && <button className="btn-outline py-2" onClick={() => run('admin_partner_set', { p_id: p.id, p_field: 'status', p_value: 'paused' }, 'Paused.')}>Pause</button>}
            {p.status === 'pending' && <button className="btn-outline py-2" onClick={() => run('admin_partner_set', { p_id: p.id, p_field: 'status', p_value: 'rejected' }, 'Rejected.')}>Reject</button>}
            <button className="btn-outline py-2" onClick={() => run('admin_partner_set', { p_id: p.id, p_field: 'w9', p_value: String(!p.w9) }, p.w9 ? 'W-9 unmarked.' : 'W-9 marked on file.')}>{p.w9 ? 'Unmark W-9' : 'W-9 received'}</button>
            <button className="btn-outline py-2" onClick={() => { const v = window.prompt('Open code limit', p.code_limit); v && run('admin_partner_set', { p_id: p.id, p_field: 'code_limit', p_value: v }, 'Limit saved.') }}>Code limit</button>
            <button className="btn-outline py-2" onClick={() => { const v = window.prompt('Payout amount in dollars', (Math.max(0, p.balance) / 100).toFixed(2)); v && run('admin_partner_payout', { p_id: p.id, p_cents: Math.round(Number(v) * 100), p_note: 'Paid' }, 'Payout recorded.') }}>Record payout</button>
          </div>
          {p.ad && (
            <div className="rounded-xl bg-neutral-100 p-3 text-sm dark:bg-neutral-800">
              <p className="font-bold">Free ad · {p.ad.status}</p>
              <p>{p.ad.headline}</p><p>{p.ad.body}</p>{p.ad.button_url && <p className="muted">{p.ad.button_text}: {p.ad.button_url}</p>}
              {p.ad.status === 'pending' && <div className="mt-2 flex gap-2">
                <button className="btn-orange py-2" onClick={() => run('admin_partner_ad', { p_id: p.id, p_approve: true, p_note: null }, 'Ad is live.')}>Approve ad</button>
                <button className="btn-outline py-2" onClick={() => { const n = window.prompt('What should they change?'); n && run('admin_partner_ad', { p_id: p.id, p_approve: false, p_note: n }, 'Sent back.') }}>Send back</button>
              </div>}
            </div>
          )}
        </div>
      ))}
    </div>
  )
}
