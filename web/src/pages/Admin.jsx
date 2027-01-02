import { AdminShopStarters } from '../components/ShopStarter'
import AdminKindness from '../components/AdminKindness'
import AdminTribute from '../components/AdminTribute'
import AdminDose from '../components/AdminDose'
import { AdminStarters } from '../components/Starter'
import { AdminPartners } from './Partner'
import AdminAdEmails from '../components/AdminAdEmails'
import { useEffect, useState } from 'react'
import { Link, useNavigate, useSearchParams } from 'react-router-dom'
import { homeFor, money, supabase, useSession, SUPABASE_URL, KEY as ANON_KEY } from '../lib/supabase'
import AuthBox from '../components/AuthBox'
import ZoneManager from '../components/ZoneManager'
import { AdminWorkplaces } from './Workplace'
import { AdminChampions } from './Champion'
import { AdminSchools } from './Schools'
import { AdminCreators } from './Digital'
import Printables from '../components/Printables'
import LocationData from '../components/LocationData'
import AdminAssociations from '../components/AdminAssociations'
import AdminSponsors from '../components/AdminSponsors'
import AdminPosts from '../components/AdminPosts'
import AdminSpotlights from '../components/AdminSpotlights'
import AdminGiftTree from '../components/AdminGiftTree'
import AdminMessages from '../components/AdminMessages'
import AdminPayoutQueue from '../components/AdminPayoutQueue'
import { MessageCard, isReady } from '../components/SponsorMessage'
import AdminAmbassadors from '../components/AdminAmbassadors'
import AdminTonight from '../components/AdminTonight'
import TrialReport from '../components/TrialReport'
import { Notice, Spinner } from '../components/Layout'

// Tabs grouped so the top row is short. Every old tab is still here, once.
const GROUPS = [
  ['Home', '🏠', ['Overview', 'Messages']],
  ['Money', '💵', ['Payouts', 'Fund', 'Supporters', 'Scans']],
  ['People', '🧑‍🤝‍🧑', ['Holders', 'Starters', 'Shop starters', 'Ambassadors', 'Heroes', 'Creators']],
  ['Businesses', '🏪', ['Ads', 'Zones', 'Ad emails', 'Tonight', 'Spotlights', 'Gift Tree']],
  ['Partner groups', '🤝', ['Partners', 'Nonprofits', 'Workplaces', 'Schools']],
  ['Content', '💬', ['Daily Dose', 'Kindness cards', 'Tribute cards', 'House messages', 'Posts', 'Updates', 'Openers']],
  ['Data and settings', '⚙️', ['Location data', 'Settings']],
]
const TABS = GROUPS.flatMap((g) => g[2])
const groupOf = (t) => GROUPS.find((g) => g[2].includes(t)) || GROUPS[0]
const when = (t) => new Date(t).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

function useTable(table, order = 'created_at', deps = []) {
  const [rows, setRows] = useState(null)
  const load = () => supabase.from(table).select('*').order(order, { ascending: false }).limit(300).then(({ data }) => setRows(data || []))
  useEffect(() => { load() }, deps) // eslint-disable-line
  return [rows, load]
}

// Top of Overview: everything waiting on you to approve or pay. Tap a row to open that tab.
function NeedsYou({ goTo }) {
  const [t, setT] = useState(null)
  useEffect(() => { supabase.rpc('admin_todo').then(({ data }) => setT(data)) }, [])
  if (!t) return <Spinner />
  const p = t.pay, a = t.approve
  const pay = [
    [p.holder_cashouts, `Holder cash-out${p.holder_cashouts === 1 ? '' : 's'} to pay · ${money(p.holder_cashouts_cents)}${p.holder_cashouts_review ? ` (${p.holder_cashouts_review} need a check)` : ''}`, 'Payouts'],
    [p.creator_cashouts, `Creator cash-out${p.creator_cashouts === 1 ? '' : 's'} to pay · ${money(p.creator_cashouts_cents)}`, 'Creators'],
    [p.plug_cashouts, `Plug cash-out${p.plug_cashouts === 1 ? '' : 's'} to pay · ${money(p.plug_cashouts_cents)}`, 'Nonprofits'],
  ].filter((r) => r[0] > 0)
  const approve = [
    [a.ambassadors, 'Ambassadors', 'Ambassadors'],
    [a.holders, 'Holders', 'Holders'],
    [a.advertisers, 'Businesses (advertisers)', 'Ads'],
    [a.ads, 'Ads', 'Ads'],
    [a.spotlights, 'Spotlights', 'Spotlights'],
    [a.creators, 'Creators', 'Creators'],
    [a.nonprofits, 'Nonprofit discounts', 'Nonprofits'],
    [a.workplace_notes, 'Workplace notes', 'Workplaces'],
    [a.schools, 'School campaigns', 'Schools'],
    [a.gift_requests, 'Gift Tree requests', 'Gift Tree'],
    [a.fraud_flags, 'Fraud flags to check', 'Scans'],
  ].filter((r) => r[0] > 0)
  const Item = ({ n, label, tab, kind }) => (
    <button onClick={() => goTo(tab)} className={`flex w-full items-center gap-3 rounded-xl p-4 text-left text-lg font-bold ${kind === 'pay' ? 'bg-orange text-black' : 'bg-neutral-900 text-white dark:bg-neutral-100 dark:text-black'}`}>
      <span className="min-w-[2.5rem] rounded-lg bg-white/90 px-2 py-1 text-center text-black">{n}</span>
      <span className="flex-1">{label}</span>
      <span>›</span>
    </button>
  )
  return (
    <div className="card space-y-3 border-2 border-orange">
      <p className="h2">Needs you</p>
      {pay.length === 0 && approve.length === 0 && <p className="text-lg">✅ Nothing to approve or pay right now.</p>}
      {pay.length > 0 && <p className="font-extrabold">💸 To pay</p>}
      {pay.map(([n, l, tab]) => <Item key={l} n={n} label={l} tab={tab} kind="pay" />)}
      {approve.length > 0 && <p className="font-extrabold">✋ To approve</p>}
      {approve.map(([n, l, tab]) => <Item key={l} n={n} label={l} tab={tab} kind="approve" />)}
    </div>
  )
}

// Team Leads: 5 per state to start. Holders who bring 5+ busy holders join the waitlist on their own each Monday.
function TeamLeads() {
  const [rows, setRows] = useState(null)
  const [msg, setMsg] = useState(null)
  const load = () => supabase.rpc('admin_team_leads').then(({ data, error }) => { if (error) setMsg(error.message); setRows(data || []) })
  useEffect(() => { load() }, [])
  async function set(id, status) {
    const { error } = await supabase.rpc('admin_set_team_lead', { p_holder: id, p_status: status })
    if (error) setMsg(error.message); load()
  }
  if (!rows) return null
  return (
    <div className="card space-y-2">
      <p className="text-lg font-extrabold">⭐ Team Leads</p>
      {msg && <p className="text-sm text-red-600">{msg}</p>}
      {rows.length === 0 && <p className="muted text-sm">None yet. A holder joins the waitlist once 5 holders they brought each get 20+ scans in a week.</p>}
      {rows.map((r) => (
        <div key={r.holder_id} className="rounded-xl bg-neutral-100 p-3 dark:bg-neutral-800">
          <p className="font-bold">#{r.code} {r.name} · {r.state} · {r.status === 'active' ? 'Team Lead' : 'Waitlist'}</p>
          <p className="text-sm">{r.recruits} holders brought · {r.active} busy this week{r.weeks_without_active ? ` · ${r.weeks_without_active} slow weeks` : ''}</p>
          <div className="mt-2 flex gap-2">
            {r.status === 'waitlist' && <button className="btn-orange py-1 text-sm" onClick={() => set(r.holder_id, 'active')}>Make Team Lead</button>}
            <button className="btn-outline py-1 text-sm" onClick={() => set(r.holder_id, 'removed')}>Remove</button>
          </div>
        </div>
      ))}
    </div>
  )
}

function GiveOnlySwitch() {
  const [on, setOn] = useState(null)
  const [busy, setBusy] = useState(false)
  const load = () => supabase.from('settings').select('value').eq('key', 'scan_give_only').maybeSingle().then(({ data }) => setOn(data?.value === true))
  useEffect(() => { load() }, [])
  async function flip() {
    setBusy(true)
    await supabase.from('settings').update({ value: !on, updated_at: new Date().toISOString() }).eq('key', 'scan_give_only')
    setBusy(false); load()
  }
  if (on === null) return null
  return (
    <div className={`card flex flex-wrap items-center justify-between gap-3 border-2 ${on ? 'border-orange bg-orange/10' : ''}`}>
      <div>
        <p className="font-extrabold">Give $3 only: {on ? 'ON' : 'OFF'}</p>
        <p className="muted text-sm">{on ? 'Every scan shows only the $3 ask ($2 to the holder, $1 to the Community Fund). No ads, no scan pay.' : 'Scans work normally: ads, scan pay, and the Give $3 button.'} Holders set to "Always" or "Never" in Edit ignore this switch.</p>
      </div>
      <button className={on ? 'btn-black' : 'btn-orange'} onClick={flip} disabled={busy}>{on ? 'Turn off' : 'Turn on'}</button>
    </div>
  )
}

function TeamPin() {
  const [set, setSet] = useState(null)
  const [pin, setPin] = useState('')
  const [msg, setMsg] = useState(null)
  useEffect(() => { supabase.rpc('admin_team_pin_is_set').then(({ data }) => setSet(!!data)) }, [])
  async function save() {
    setMsg(null)
    const { error } = await supabase.rpc('admin_set_team_pin', { p_pin: pin })
    if (error) return setMsg({ kind: 'error', text: error.message })
    setPin(''); setSet(true); setMsg({ kind: 'ok', text: 'Team PIN saved.' })
  }
  if (set === null) return null
  return (
    <div className="card space-y-2">
      <p className="font-extrabold">Team PIN {set ? '✅' : '(not set)'}</p>
      <p className="muted text-sm">Used on a claim page to replace a holder's lost sign, when you're not logged in as admin. 6 to 12 numbers. 5 wrong tries locks it for an hour.</p>
      <div className="flex gap-2">
        <input className="input flex-1" type="password" inputMode="numeric" autoComplete="new-password" placeholder={set ? 'New PIN' : 'Pick a PIN'} value={pin} onChange={(e) => setPin(e.target.value)} />
        <button type="button" className="btn-orange py-2" onClick={save}>{set ? 'Change' : 'Save'}</button>
      </div>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
    </div>
  )
}

function GiveFunnel() {
  const [rows, setRows] = useState(null)
  const [range, setRange] = useState('today')
  useEffect(() => { supabase.rpc('admin_give_funnel').then(({ data }) => setRows(data || [])) }, [])
  if (!rows) return null
  const k = range === 'today' ? { s: 'scans_today', h: 'hits_today', t: 'taps_today', g: 'gifts_today' } : { s: 'scans_7', h: 'hits_7', t: 'taps_7', g: 'gifts_7' }
  const tot = (f) => rows.reduce((a, r) => a + Number(r[f] || 0), 0)
  const pct = (g, s) => (s > 0 ? `${Math.round((g / s) * 100)}%` : '–')
  return (
    <div className="card space-y-3">
      <div className="flex items-center justify-between gap-2">
        <p className="font-extrabold">Scans and gifts</p>
        <div className="flex gap-1">
          {[['today', 'Today'], ['7', 'Last 7 days']].map(([v, l]) => <button key={v} type="button" onClick={() => setRange(v)} className={`rounded-lg px-3 py-1 text-sm font-bold ${range === v ? 'bg-orange text-ink' : 'border border-neutral-300 dark:border-neutral-600'}`}>{l}</button>)}
        </div>
      </div>
      <p className="muted text-sm">People = different phones that scanned. Tapped Give = they pressed the Give button. Gave = the gift went through.</p>
      <p className="text-lg font-bold">{tot(k.s)} people scanned · {tot(k.t)} tapped Give · {tot(k.g)} gave ({pct(tot(k.g), tot(k.s))})</p>
      <div className="overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="border-b border-neutral-300 dark:border-neutral-600"><th className="py-1 pr-2">Holder</th><th className="py-1 pr-2 text-right">People</th><th className="py-1 pr-2 text-right">All scans</th><th className="py-1 pr-2 text-right">Tapped Give</th><th className="py-1 pr-2 text-right">Gave</th><th className="py-1 text-right">%</th></tr></thead>
          <tbody>
            {rows.map((r) => (
              <tr key={r.code} className="border-b border-neutral-200 dark:border-neutral-700">
                <td className="py-1 pr-2 font-bold">#{r.code} {r.name || ''}</td>
                <td className="py-1 pr-2 text-right">{r[k.s]}</td>
                <td className="py-1 pr-2 text-right">{r[k.h]}</td>
                <td className="py-1 pr-2 text-right">{r[k.t]}</td>
                <td className="py-1 pr-2 text-right">{r[k.g]}</td>
                <td className="py-1 text-right">{pct(r[k.g], r[k.s])}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {range === '7' && <p className="muted text-sm">Given in the last 7 days (before card fees): {money(tot('given_cents_7'))}</p>}
    </div>
  )
}

function SigninRequests() {
  const [rows, setRows] = useState([])
  const load = () => supabase.rpc('admin_signin_requests').then(({ data }) => setRows(data || []))
  useEffect(() => { load() }, [])
  if (!rows.length) return null
  return (
    <div className="card space-y-3 border-2 border-orange">
      <p className="font-extrabold">📱 Sign-in link requests ({rows.length})</p>
      <p className="muted text-sm">These people asked for a sign-in link by text. Make the link, text it from your phone, then tap Done.</p>
      {rows.map((r) => (
        <div key={r.id} className="space-y-2 rounded-xl bg-neutral-100 p-3 dark:bg-neutral-800">
          <p className="font-bold">{r.code ? `Holder #${r.code}${r.name ? ` (${r.name})` : ''}` : 'No account with this number'} · {r.phone} · {new Date(r.at).toLocaleString()}</p>
          {r.holder_id && <SigninLink h={{ id: r.holder_id }} />}
          <button type="button" className="btn-outline w-full py-2" onClick={() => supabase.rpc('admin_done_signin_request', { p_id: r.id }).then(load)}>Done</button>
        </div>
      ))}
    </div>
  )
}

function UpdateList() {
  const [d, setD] = useState(null)
  const [copied, setCopied] = useState(false)
  useEffect(() => { supabase.rpc('admin_update_subscribers').then(({ data }) => setD(data)) }, [])
  if (!d) return null
  const copy = () => { navigator.clipboard?.writeText(d.emails.map((e) => e.email).join('\n')); setCopied(true); setTimeout(() => setCopied(false), 1500) }
  return (
    <div className="card space-y-2">
      <p className="font-extrabold">Stay updated list: {d.count} {d.count === 1 ? 'person' : 'people'}</p>
      <p className="muted text-sm">{d.last_7} new in the last 7 days. People who tapped "Stay updated" after scanning or giving. Paste the list into Brevo to email them.</p>
      {d.count > 0 && <button className="btn-outline py-2" onClick={copy}>{copied ? 'Copied!' : 'Copy all emails'}</button>}
    </div>
  )
}

function RepeatCrowders() {
  const [rows, setRows] = useState([])
  useEffect(() => { supabase.rpc('admin_crowders').then(({ data }) => setRows(data || [])) }, [])
  if (!rows.length) return null
  return (
    <div className="card border-2 border-orange">
      <p className="font-extrabold">Holders who keep crowding others</p>
      <p className="muted text-sm">They moved in within 20 ft of another holder on 3+ days in the last 2 weeks. Nobody lost pay. You decide what to do.</p>
      <ul className="mt-2 divide-y divide-neutral-200 dark:divide-neutral-700">
        {rows.map((r) => <li key={r.id} className="flex justify-between py-2 text-sm"><span>{r.first_name} #{r.holder_code}</span><span className="font-bold">{r.days} days · last {r.last_day}</span></li>)}
      </ul>
    </div>
  )
}

function Overview({ goTo }) {
  const [o, setO] = useState(null)
  useEffect(() => { supabase.rpc('admin_overview').then(({ data }) => setO(data)) }, [])
  const box = (l, v) => <div className="card"><p className="muted text-sm">{l}</p><p className="text-2xl font-extrabold">{v}</p></div>
  return (
    <div className="space-y-4">
      <NeedsYou goTo={goTo} />
      <GiveOnlySwitch />
      <SigninRequests />
      <GiveFunnel />
      <TeamPin />
      <RepeatCrowders />
      <TeamLeads />
      <UpdateList />
      {!o ? <Spinner /> : <>
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        {box('Community Fund', money(o.fund_balance_cents))}
        {box('Scans today', o.scans_today)}
        {box('Verified today', o.verified_today)}
        {box('Data only scans today', o.data_only_today ?? 0)}
        {box('Paid to holders today', money(o.paid_today_cents))}
        {box('Platform earned (all time)', money(o.platform_total_cents))}
      </div>
      <div className="card"><p className="font-bold">Scans today by status</p><pre className="mt-2 whitespace-pre-wrap text-sm">{JSON.stringify(o.status_today, null, 1)}</pre></div>
      <div className="card"><p className="font-bold">"What's next" taps (all time)</p><pre className="mt-2 text-sm">{JSON.stringify(o.taps, null, 1)}</pre></div>
      </>}
    </div>
  )
}

function SigninLink({ h }) {
  const [out, setOut] = useState(null)
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [copied, setCopied] = useState(false)
  async function make() {
    setErr(null); setBusy(true)
    try {
      const { data: s } = await supabase.auth.getSession()
      const res = await fetch(`${SUPABASE_URL}/functions/v1/admin-signin-link`, { method: 'POST', headers: { 'Content-Type': 'application/json', apikey: ANON_KEY, Authorization: `Bearer ${s?.session?.access_token}` }, body: JSON.stringify({ holder_id: h.id }) })
      const j = await res.json().catch(() => ({}))
      if (!res.ok || !j.ok) throw new Error(j.error || 'Could not make a link.')
      setOut(j)
    } catch (e) { setErr(e.message) } finally { setBusy(false) }
  }
  const msg = out ? `Here's your Us In It sign-in link (holder #${out.code}). It works once: ${out.url}` : ''
  return (
    <div className="rounded-xl border-2 border-neutral-300 p-3 dark:border-neutral-600">
      <p className="font-bold">Sign-in link for this holder</p>
      <p className="muted text-sm">For holders with no email, or who can't get in. Text it to them from your phone. It works one time and expires soon.</p>
      {!out && <button type="button" className="btn-black mt-2 w-full py-2" disabled={busy} onClick={make}>{busy ? 'Making…' : 'Make a sign-in link'}</button>}
      {out && (
        <div className="mt-2 space-y-2">
          {out.phone && <a className="btn-orange block w-full py-2 text-center" href={`sms:${out.phone}?&body=${encodeURIComponent(msg)}`}>Text it to {out.phone}</a>}
          <button type="button" className="btn-outline w-full py-2" onClick={() => { navigator.clipboard?.writeText(msg); setCopied(true) }}>{copied ? 'Copied!' : 'Copy the message'}</button>
        </div>
      )}
      {err && <div className="mt-2"><Notice kind="error">{err}</Notice></div>}
    </div>
  )
}

function HolderEdit({ h, onDone }) {
  const [f, setF] = useState({ first_name: h.first_name || '', story: h.story || '', general_area: h.general_area || '', photo_url: h.photo_url || '', daily_goal: h.daily_goal ?? '', listed_in_directory: h.listed_in_directory, allow_champions: h.allow_champions, give_mode: h.give_mode || 'follow' })
  const [err, setErr] = useState(null)
  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })
  async function save() {
    setErr(null)
    if (!f.first_name.trim()) return setErr('First name is required.')
    const { error } = await supabase.from('holders').update({ ...f, first_name: f.first_name.trim(), photo_url: f.photo_url || null, daily_goal: f.daily_goal === '' ? null : Number(f.daily_goal) }).eq('id', h.id)
    if (error) return setErr(error.message)
    onDone()
  }
  return (
    <div className="card space-y-3">
      <h2 className="h2">Edit {h.first_name}{h.holder_code ? ` #${h.holder_code}` : ''}</h2>
      <label className="block text-sm font-bold">First name<input className="input" maxLength={40} value={f.first_name} onChange={set('first_name')} /></label>
      <label className="block text-sm font-bold">Story<textarea className="input min-h-[120px]" maxLength={1000} value={f.story} onChange={set('story')} /></label>
      <label className="block text-sm font-bold">General area<input className="input" maxLength={80} value={f.general_area} onChange={set('general_area')} /></label>
      <label className="block text-sm font-bold">Daily scan goal (blank = default)<input className="input" inputMode="numeric" value={f.daily_goal} onChange={set('daily_goal')} /></label>
      {f.photo_url && <div className="flex items-center gap-3"><img src={f.photo_url} alt="" className="h-16 w-16 rounded-full object-cover" /><button className="btn-outline py-2" onClick={() => setF({ ...f, photo_url: '' })}>Remove photo</button></div>}
      <label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-[#FF6A00]" checked={f.listed_in_directory} onChange={set('listed_in_directory')} />Listed in public directory</label>
      <label className="flex items-center gap-3"><input type="checkbox" className="h-5 w-5 accent-[#FF6A00]" checked={f.allow_champions} onChange={set('allow_champions')} />Allows Heroes</label>
      <label className="block text-sm font-bold">What scans show for {h.first_name || 'this holder'}
        <select className="input" value={f.give_mode} onChange={set('give_mode')}>
          <option value="follow">Follow the main switch</option>
          <option value="always">Always Give $3 only (no ads, no scan pay)</option>
          <option value="never">Never show Give $3 (ads only)</option>
        </select>
      </label>
      <SigninLink h={h} />
      {err && <Notice kind="error">{err}</Notice>}
      <div className="flex gap-2"><button className="btn-outline flex-1" onClick={onDone}>Cancel</button><button className="btn-orange flex-1" onClick={save}>Save changes</button></div>
    </div>
  )
}

function DataAccounts() {
  const [f, setF] = useState({ email: 'data1@usinit.com', password: '' })
  const [msg, setMsg] = useState(null)
  async function save(e) {
    e.preventDefault(); setMsg(null)
    const { data, error } = await supabase.functions.invoke('admin-users', { body: { action: 'set_password', email: f.email, password: f.password } })
    const err = error?.message || data?.error
    setMsg(err ? { k: 'error', t: err } : { k: 'ok', t: `Password set for ${f.email}. You can sign in with it now.` })
    if (!err) setF({ ...f, password: '' })
  }
  return (
    <form className="card space-y-2" onSubmit={save}>
      <p className="font-extrabold">Data accounts (test holders, scans never pay)</p>
      <div className="flex flex-wrap gap-2">
        <select className="input w-56" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })}>
          <option>data1@usinit.com</option><option>data2@usinit.com</option>
        </select>
        <input className="input w-48" type="password" autoComplete="new-password" placeholder="New password (6+)" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} />
        <button className="btn-orange py-2">Set password</button>
      </div>
      {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
    </form>
  )
}

function Holders() {
  const [rows, load] = useTable('holders')
  const [printing, setPrinting] = useState(null)
  const [editing, setEditing] = useState(null)
  const [msg, setMsg] = useState(null)
  if (printing) return <div><button className="no-print mb-3 font-bold underline" onClick={() => setPrinting(null)}>← Back</button><Printables holder={printing} /></div>
  if (editing) return <HolderEdit h={editing} onDone={() => { setEditing(null); load() }} />
  if (!rows) return <Spinner />
  async function approve(h) { const { data, error } = await supabase.rpc('approve_holder', { p_holder: h.id }); setMsg(error ? { k: 'error', t: error.message } : { k: 'ok', t: `${h.first_name} approved as #${data}` }); load() }
  async function setStatus(h, status) { await supabase.from('holders').update({ status }).eq('id', h.id); load() }
  async function setPool(h, on) { const { error } = await supabase.from('holders').update({ in_location_pool: on }).eq('id', h.id); setMsg(error ? { k: 'error', t: error.message } : { k: 'ok', t: `${h.first_name} ${on ? 'added to' : 'removed from'} the location pool.` }); load() }
  async function setDataOnly(h, on) { const { error } = await supabase.rpc('admin_set_holder_data_only', { p_holder: h.id, p_on: on }); setMsg(error ? { k: 'error', t: error.message } : { k: 'ok', t: on ? `${h.first_name} is now data only. Scans count but never pay.` : `${h.first_name} gets paid for scans again.` }); load() }
  async function forget(h) { if (!window.confirm(`Delete all of ${h.first_name}'s shared location pings? Us In It keeps its own scan records.`)) return; const { error } = await supabase.rpc('admin_forget_shared_pings', { p_holder: h.id }); setMsg(error ? { k: 'error', t: error.message } : { k: 'ok', t: `${h.first_name}'s shared pings were deleted.` }) }
  return (
    <div className="space-y-3">
      <DataAccounts />
      {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
      {rows.length === 0 && <p className="muted">No holders yet.</p>}
      {rows.map((h) => (
        <div key={h.id} className="card flex flex-wrap items-center gap-3">
          {h.photo_url ? <img src={h.photo_url} alt="" className="h-14 w-14 rounded-full object-cover" /> : <div className="h-14 w-14 rounded-full bg-neutral-200" />}
          <div className="min-w-0 flex-1">
            <p className="font-extrabold">{h.first_name} {h.holder_code ? `#${h.holder_code}` : ''} <span className="pill bg-neutral-200 text-neutral-800">{h.status}</span></p>
            <p className="muted truncate text-sm">{h.general_area} · joined {when(h.created_at)}</p>
            {h.story && <p className="mt-1 line-clamp-2 text-sm">{h.story}</p>}
            <p className="mt-1 text-sm">
              {h.housing_unstable ? <span className="pill bg-orange/20 text-neutral-900 dark:text-white">Shares spots: Yes</span> : <span className="muted">Shares spots: No</span>}
              {' · '}Location pool: <b>{h.in_location_pool ? 'On' : 'Off'}</b>
              {h.data_only && <>{' · '}<span className="pill bg-black text-white">Data only, no pay</span></>}
              {h.give_mode === 'always' && <>{' · '}<b>Always Give $3 only</b></>}
              {h.give_mode === 'never' && <>{' · '}<b>Never shows Give $3</b></>}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {h.status !== 'active' && <button className="btn-orange py-2" onClick={() => approve(h)}>Approve</button>}
            {h.status === 'active' && <button className="btn-outline py-2" onClick={() => setPrinting(h)}>Print</button>}
            <button className="btn-black py-2" onClick={() => setEditing(h)}>Edit</button>
            <button className="btn-outline py-2" onClick={() => setDataOnly(h, !h.data_only)}>{h.data_only ? 'Pay scans again' : 'Data only'}</button>
            <button className="btn-outline py-2" onClick={() => setPool(h, !h.in_location_pool)}>{h.in_location_pool ? 'Pool off' : 'Pool on'}</button>
            {h.in_location_pool !== undefined && <button className="btn-outline py-2" onClick={() => forget(h)}>Delete shared pings</button>}
            {h.status !== 'deactivated' ? <button className="btn-outline py-2" onClick={() => setStatus(h, 'deactivated')}>Turn off</button>
              : h.holder_code && <button className="btn-outline py-2" onClick={() => setStatus(h, 'active')}>Turn back on</button>}
          </div>
        </div>
      ))}
    </div>
  )
}

function Zones() { return <ZoneManager isAdmin /> }

function Updates() {
  const [rows, setRows] = useState(null)
  const load = () => supabase.rpc('admin_recent_updates').then(({ data }) => setRows(data || []))
  useEffect(() => { load() }, [])
  async function hide(u) { await supabase.from('holder_updates').update({ hidden: !u.hidden }).eq('id', u.id); load() }
  if (!rows) return <Spinner />
  return (
    <div className="space-y-3">
      <p className="muted">Updates holders post for their followers. Hide anything that shares where someone is staying, private info, or breaks the rules.</p>
      {rows.length === 0 && <p className="muted">No updates yet.</p>}
      {rows.map((u) => (
        <div key={u.id} className="card space-y-1">
          <p className="text-sm font-bold">{u.first_name} #{u.code} · {when(u.created_at)}{u.hidden ? ' · HIDDEN' : ''}</p>
          <p className="whitespace-pre-line">{u.body}</p>
          {u.photo_url && <img src={u.photo_url} alt="" className="max-h-48 rounded-lg object-cover" />}
          <button className="btn-outline py-2" onClick={() => hide(u)}>{u.hidden ? 'Show again' : 'Hide'}</button>
        </div>
      ))}
    </div>
  )
}

function Nonprofits() {
  const [o, setO] = useState(null)
  const [err, setErr] = useState(null)
  const load = () => supabase.rpc('admin_plug_overview').then(({ data }) => setO(data))
  useEffect(() => { load() }, [])
  async function run(fn, args) { setErr(null); const { error } = await supabase.rpc(fn, args); if (error) setErr(error.message); load() }
  if (!o) return <Spinner />
  return (
    <div className="space-y-6">
      <p className="muted">The Plug for Nonprofits: verified nonprofits carry each other's messages. Each scan costs the sender $0.05 (host $0.04, Us In It $0.01). Approve outreach messages in the Ads tab.</p>
      {err && <Notice kind="error">{err}</Notice>}
      <div className="space-y-3">
        <h2 className="h2">Nonprofit applications</h2>
        {o.applications.length === 0 && <p className="muted">None yet.</p>}
        {o.applications.map((a) => (
          <div key={a.id} className="card space-y-1">
            <p className="font-bold">{a.name}{a.kind ? ` · ${a.kind}` : ''} <span className="pill ml-2 bg-neutral-200 text-neutral-800">{a.status}</span></p>
            <p className="text-sm">Contact: {a.contact || '—'} · EIN: {a.ein || '—'}</p>
            {a.proof && <a href={a.proof} target="_blank" rel="noopener noreferrer" className="text-sm font-bold underline">Open their proof link</a>}
            <p className="muted text-xs">Check the EIN on the IRS Tax Exempt Organization Search or the Minnesota Secretary of State before approving.</p>
            <div className="flex gap-2 pt-1">
              {a.status !== 'approved' && <button className="btn-orange py-2" onClick={() => run('admin_set_nonprofit', { p_adv: a.id, p_ok: true })}>Approve</button>}
              {a.status !== 'rejected' && <button className="btn-outline py-2" onClick={() => run('admin_set_nonprofit', { p_adv: a.id, p_ok: false })}>{a.status === 'approved' ? 'Remove approval' : 'Reject'}</button>}
            </div>
          </div>
        ))}
      </div>
      <div className="space-y-3">
        <h2 className="h2">Host cash-out requests</h2>
        {o.cashouts.length === 0 && <p className="muted">None yet.</p>}
        {o.cashouts.map((c) => (
          <div key={c.id} className="card flex flex-wrap items-center justify-between gap-2">
            <span><b>{c.host}</b> · {money(c.amount_cents)} · {when(c.created_at)} · {c.status}</span>
            {c.status === 'pending' && <span className="flex gap-2">
              <button className="btn-orange py-2" onClick={() => { const m = prompt('How did you pay them? (check, Cash App, bank transfer…)'); if (m) run('admin_plug_cashout', { p_req: c.id, p_paid: true, p_method: m }) }}>Mark paid</button>
              <button className="btn-outline py-2" onClick={() => run('admin_plug_cashout', { p_req: c.id, p_paid: false })}>Reject</button>
            </span>}
          </div>
        ))}
      </div>
      <div className="space-y-3">
        <h2 className="h2">Messages being carried</h2>
        {o.hostings.length === 0 && <p className="muted">None yet.</p>}
        {o.hostings.map((h) => (
          <div key={h.id} className="card text-sm"><b>{h.from}</b> carried by <b>{h.host}</b> · {h.status}{h.code ? ` · code ${h.code}` : ''} · {h.scans} scans</div>
        ))}
      </div>
    </div>
  )
}

function Ads() {
  const [ads, loadAds] = useTable('ads')
  const [advs, loadAdvs] = useTable('advertisers')
  const [q, setQ] = useState('')
  const [only, setOnly] = useState(null) // advertiser id: show just their ads
  if (!ads || !advs) return <Spinner />
  const advName = (id) => advs.find((a) => a.id === id)?.business_name || '?'
  async function adStatus(a, status) { await supabase.from('ads').update({ status }).eq('id', a.id); loadAds() }
  async function advStatus(a, status) { await supabase.from('advertisers').update({ status }).eq('id', a.id); loadAdvs() }
  const t = q.trim().toLowerCase()
  const waitingFirst = (x, y) => (x.status === 'pending' ? 0 : 1) - (y.status === 'pending' ? 0 : 1)
  const advHits = [...advs].sort(waitingFirst).filter((a) => !t || `${a.business_name} ${a.contact_name || ''} ${a.phone || ''} ${a.status}`.toLowerCase().includes(t))
  const adHits = [...ads].sort(waitingFirst).filter((a) => (only ? a.advertiser_id === only : true)
    && (!t || only || `${a.headline} ${a.body || ''} ${advName(a.advertiser_id)} ${a.status}`.toLowerCase().includes(t)))
  const countAds = (id) => ads.filter((x) => x.advertiser_id === id).length
  function showAds(a) { setOnly(a.id); setTimeout(() => document.getElementById('admin-ads')?.scrollIntoView({ behavior: 'smooth' }), 50) }
  return (
    <div className="space-y-6">
      <input className="input" placeholder="Search businesses or ads (name, phone, headline, waiting…)" value={q} onChange={(e) => { setQ(e.target.value); setOnly(null) }} />
      <div className="space-y-3">
        <h2 className="h2">Advertisers <span className="muted text-base font-normal">({advHits.length}{t ? ` of ${advs.length}` : ''})</span></h2>
        {advHits.length === 0 && <p className="muted">{t ? `No businesses match "${q}".` : 'No advertisers yet.'}</p>}
        {advHits.map((a) => (
          <div key={a.id} className="card flex flex-wrap items-center justify-between gap-2">
            <span className="flex flex-wrap items-center gap-2">
              <span><b>{a.business_name}</b> · {a.contact_name} {a.phone} · balance {money(a.balance_cents)} · <i>{a.status}</i></span>
              <button className="btn-black py-1 text-sm" onClick={() => showAds(a)}>Ads ({countAds(a.id)})</button>
            </span>
            <span className="flex gap-2">
              {a.status !== 'approved' && <button className="btn-orange py-2" onClick={() => advStatus(a, 'approved')}>Approve</button>}
              {a.status !== 'suspended' && <button className="btn-outline py-2" onClick={() => advStatus(a, 'suspended')}>Suspend</button>}
            </span>
          </div>
        ))}
      </div>
      <div id="admin-ads" className="space-y-3">
        <h2 className="h2">Ads <span className="muted text-base font-normal">({adHits.length})</span></h2>
        {only && <p className="text-sm">Showing ads for <b>{advName(only)}</b> · <button className="font-bold underline" onClick={() => setOnly(null)}>Show all ads</button></p>}
        {adHits.length === 0 && <p className="muted">{only ? 'This business has no ads yet.' : t ? `No ads match "${q}".` : 'No ads yet.'}</p>}
        {adHits.map((a) => (
          <div key={a.id} className="card">
            <p className="font-extrabold">{a.headline} <span className="pill bg-neutral-200 text-neutral-800">{a.ad_type === 'message' ? 'kind message' : a.ad_type}</span> <span className="pill bg-orange/20">{a.status}</span>
              {a.ad_type === 'message' && !isReady(a.headline) && <span className="pill ml-1 bg-red-100 text-red-800">custom message</span>}
              {a.ad_type === 'message' && a.button_url && <span className="pill ml-1 bg-red-100 text-red-800">has link</span>}</p>
            {a.ad_type === 'message' && (
              <div className="my-2 max-w-sm">
                <MessageCard preview text={a.headline} signedBy={a.signed_by} mode={a.link_mode} linkText={a.link_text} url={a.button_url} />
                {a.button_url && <p className="mt-1 break-all text-sm">Link goes to: <b>{a.button_url}</b>{a.link_mode === 'words' ? ` (on the words "${a.link_text}")` : ' (on the whole message)'}</p>}
              </div>
            )}
            <p className="text-sm">{a.body}</p>
            {a.coupon_text && <p className="text-sm font-bold">🎟️ Coupon: {a.coupon_text}{a.coupon_terms ? ` · ${a.coupon_terms}` : ''} · good {a.coupon_days} days</p>}
            <p className="muted text-sm">{advName(a.advertiser_id)} · {(a.zone_ids || []).length} zone{(a.zone_ids || []).length === 1 ? '' : 's'} · {a.views} scans · {a.clicks} taps · {a.button_url}</p>
            {a.ad_type === 'political' && <p className="text-sm font-bold">Disclaimer: Prepared and paid for by the {a.political_committee}, {a.political_address}. Reg: {a.political_registration || 'none'}</p>}
            <TrialControls a={a} reload={loadAds} />
            <AdPlaces a={a} />
            <div className="mt-2 flex gap-2">
              {a.status !== 'active' && <button className="btn-orange py-2" onClick={() => adStatus(a, 'active')}>Approve and run</button>}
              {a.status === 'active' && <button className="btn-outline py-2" onClick={() => adStatus(a, 'paused')}>Pause</button>}
              {a.status !== 'rejected' && <button className="btn-outline py-2" onClick={() => adStatus(a, 'rejected')}>Reject</button>}
            </div>
          </div>
        ))}
      </div>
    </div>
  )
}

// Which placed QR codes show this ad after the one swipe. Codes from the Host page, comma separated.
function AdPlaces({ a }) {
  const [codes, setCodes] = useState('')
  const [msg, setMsg] = useState(null)
  useEffect(() => {
    supabase.rpc('admin_ad_places', { p_ad: a.id }).then(({ data }) => setCodes(data?.codes || ''))
  }, [a.id])
  async function save() {
    setMsg(null)
    const { data, error } = await supabase.rpc('admin_ad_places', { p_ad: a.id, p_codes: codes })
    if (error) return setMsg(error.message)
    setMsg(`Saved. Shows at ${data.set} place${data.set === 1 ? '' : 's'}.${data.unknown?.length ? ` Not found or not claimed: ${data.unknown.join(', ')}.` : ''} It only shows once the ad is running.`)
  }
  return (
    <div className="mt-2">
      <p className="text-sm font-bold">📍 Show at these QR places (one swipe after the place's message):</p>
      <div className="mt-1 flex flex-wrap gap-2">
        <input className="input min-w-0 flex-1" placeholder="Codes, like ABC123, XYZ789 (empty = none)" value={codes} onChange={(e) => setCodes(e.target.value)} />
        <button type="button" className="btn-outline py-1 text-sm" onClick={save}>Save places</button>
      </div>
      {msg && <p className="mt-1 text-sm">{msg}</p>}
    </div>
  )
}

// Free trial: the business's ad shows on Community Fund scans in its zones. The fund pays holders, the business pays nothing.
function TrialControls({ a, reload }) {
  const [err, setErr] = useState(null)
  const on = a.trial_until && new Date(a.trial_until) > new Date()
  async function set(days) {
    if (days === 0 && !confirm('End this free trial now?')) return
    setErr(null)
    const { error } = await supabase.rpc('admin_set_trial', { p_ad: a.id, p_days: days })
    if (error) setErr(error.message); reload()
  }
  return (
    <div className="mt-2">
      {!on && (
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-sm font-bold">🎁 Free trial:</span>
          <button className="btn-outline py-1 text-sm" onClick={() => set(7)}>1 week</button>
          <button className="btn-outline py-1 text-sm" onClick={() => set(14)}>2 weeks</button>
        </div>
      )}
      {on && <button className="btn-outline py-1 text-sm" onClick={() => set(0)}>End free trial now</button>}
      {(on || a.trial_started_at) && (a.status !== 'active' || !(a.zone_ids || []).length) && on && (
        <p className="mt-1 text-sm font-bold text-red-600">Not showing yet: {a.status !== 'active' ? 'approve the ad' : 'the business needs at least one zone'}.</p>
      )}
      {err && <p className="text-sm text-red-600">{err}</p>}
      {a.trial_started_at && <TrialReport adId={a.id} admin />}
    </div>
  )
}

function Fund() {
  const [rows, load] = useTable('community_fund_transactions')
  const [amt, setAmt] = useState('')
  const [note, setNote] = useState('')
  const [err, setErr] = useState(null)
  const bal = (rows || []).reduce((a, r) => a + r.amount_cents, 0)
  async function deposit() {
    setErr(null)
    const cents = Math.round(Number(amt) * 100)
    if (!cents) return setErr('Enter an amount.')
    const { error } = await supabase.rpc('admin_fund_deposit', { p_cents: cents, p_note: note || 'Admin deposit' })
    if (error) return setErr(error.message)
    setAmt(''); setNote(''); load()
  }
  async function undo(r) {
    if (!confirm(`Undo the ${money(r.amount_cents)} deposit? This adds a correcting entry so your records stay complete.`)) return
    const { error } = await supabase.rpc('admin_undo_fund_deposit', { p_tx: r.id })
    setErr(error?.message || null); load()
  }
  return (
    <div className="space-y-4">
      <p className="muted">Money records can't be edited, so your books always add up. Use Undo to reverse a deposit you added by mistake.</p>
      <div className="card"><p className="muted text-sm">Balance</p><p className="text-3xl font-extrabold">{money(bal)}</p></div>
      <div className="card space-y-2">
        <p className="font-bold">Record money you added (example: your $500 launch deposit). Use a minus sign to correct a mistake.</p>
        <div className="grid gap-2 sm:grid-cols-[150px_1fr_auto]">
          <input className="input" inputMode="decimal" placeholder="500" value={amt} onChange={(e) => setAmt(e.target.value)} />
          <input className="input" placeholder="Note" value={note} onChange={(e) => setNote(e.target.value)} />
          <button className="btn-orange" onClick={deposit}>Add</button>
        </div>
        {err && <Notice kind="error">{err}</Notice>}
      </div>
      <div className="card"><ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-700">
        {(rows || []).slice(0, 100).map((r) => (
          <li key={r.id} className="flex items-center justify-between gap-2 py-2">
            <span>{r.source}{r.donor_name ? ` · ${r.donor_name}` : ''}{r.note ? ` · ${r.note}` : ''} · {when(r.created_at)}{r.undone ? ' · undone' : ''}</span>
            <span className="flex items-center gap-2"><b>{money(r.amount_cents)}</b>
              {r.source === 'admin_deposit' && !r.undone && <button className="btn-outline px-3 py-1 text-sm" onClick={() => undo(r)}>Undo</button>}</span>
          </li>
        ))}
      </ul></div>
    </div>
  )
}

function HouseMessages() {
  const [rows, load] = useTable('house_messages')
  const blank = { kind: 'positive', headline: '', body: '', image_url: '', button_text: '', button_url: '', weight: 1 }
  const [f, setF] = useState(blank)
  const [editing, setEditing] = useState(null)
  const [err, setErr] = useState(null)
  function startEdit(m) {
    setEditing(m); setErr(null)
    setF({ kind: m.kind, headline: m.headline || '', body: m.body || '', image_url: m.image_url || '', button_text: m.button_text || '', button_url: m.button_url || '', weight: m.weight })
    window.scrollTo({ top: 0, behavior: 'smooth' })
  }
  function cancel() { setEditing(null); setF(blank); setErr(null) }
  async function save() {
    setErr(null)
    if (!f.body.trim()) return setErr('Add the message text.')
    if (f.button_url && !/^https?:\/\//i.test(f.button_url)) return setErr('The button link must start with https://')
    const row = { ...f, headline: f.headline || null, image_url: f.image_url || null, button_text: f.button_text || null, button_url: f.button_url || null, weight: Number(f.weight) || 1 }
    const { error } = editing
      ? await supabase.from('house_messages').update(row).eq('id', editing.id)
      : await supabase.from('house_messages').insert(row)
    if (error) return setErr(error.message)
    cancel(); load()
  }
  async function toggle(m) { await supabase.from('house_messages').update({ active: !m.active }).eq('id', m.id); load() }
  async function del(m) { if (confirm('Delete this message?')) { await supabase.from('house_messages').delete().eq('id', m.id); if (editing?.id === m.id) cancel(); load() } }
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value })
  return (
    <div className="space-y-4">
      <p className="muted">These show when the Community Fund pays for a scan. Positive messages also show to people whose scan didn't count.</p>
      {editing && <Notice>Editing a saved message. Make your changes, then click Save changes.</Notice>}
      <div className="card space-y-2">
        <div className="grid grid-cols-2 gap-2">
          <button className={f.kind === 'positive' ? 'btn-black' : 'btn-outline'} onClick={() => setF({ ...f, kind: 'positive' })}>Positive message</button>
          <button className={f.kind === 'project_promo' ? 'btn-black' : 'btn-outline'} onClick={() => setF({ ...f, kind: 'project_promo' })}>Promote a project</button>
        </div>
        {f.kind === 'project_promo' && <input className="input" placeholder="Headline, like Need fast cash? Try BridgeWork" value={f.headline} onChange={set('headline')} />}
        <textarea className="input" placeholder="Message text" value={f.body} onChange={set('body')} />
        {f.kind === 'project_promo' && <>
          <input className="input" placeholder="Image link (optional)" value={f.image_url} onChange={set('image_url')} />
          <div className="grid grid-cols-2 gap-2"><input className="input" placeholder="Button text" value={f.button_text} onChange={set('button_text')} /><input className="input" placeholder="Button link https://…" value={f.button_url} onChange={set('button_url')} /></div>
        </>}
        <label className="text-sm font-bold">How often (weight)<input className="input" type="number" min="1" value={f.weight} onChange={set('weight')} /></label>
        {err && <Notice kind="error">{err}</Notice>}
        <div className="flex gap-2">
          {editing && <button className="btn-outline flex-1" onClick={cancel}>Cancel</button>}
          <button className="btn-orange flex-1" onClick={save}>{editing ? 'Save changes' : 'Add message'}</button>
        </div>
      </div>
      {(rows || []).map((m) => (
        <div key={m.id} className={`card ${editing?.id === m.id ? 'border-orange' : ''}`}>
          <p className="font-bold">{m.kind === 'positive' ? 'Positive' : 'Promo'}{m.headline ? `: ${m.headline}` : ''} {m.active ? '' : '(off)'}</p>
          <p className="text-sm">{m.body}</p>
          <p className="muted text-sm">weight {m.weight} · {m.views} views · {m.clicks} taps</p>
          <div className="mt-2 flex gap-2"><button className="btn-black py-2" onClick={() => startEdit(m)}>Edit</button><button className="btn-outline py-2" onClick={() => toggle(m)}>{m.active ? 'Turn off' : 'Turn on'}</button><button className="btn-outline py-2" onClick={() => del(m)}>Delete</button></div>
        </div>
      ))}
    </div>
  )
}

function Openers() {
  const [rows, load] = useTable('launch_openers', 'sort')
  if (!rows) return <Spinner />
  async function save(o, patch) { await supabase.from('launch_openers').update(patch).eq('id', o.id); load() }
  return (
    <div className="space-y-3">
      <p className="muted">Shown for 3 seconds on scans paid by the Community Fund, after "You just helped [First Name] earn money. 🙌"</p>
      {[...rows].sort((a, b) => a.sort - b.sort).map((o) => (
        <div key={o.id} className="card space-y-2">
          <textarea className="input" defaultValue={o.body} onBlur={(e) => e.target.value !== o.body && save(o, { body: e.target.value })} />
          <div className="flex flex-wrap items-center gap-3 text-sm">
            <button className="btn-outline py-2" onClick={() => save(o, { active: !o.active })}>{o.active ? 'On (tap to turn off)' : 'Off (tap to turn on)'}</button>
            <label className="font-bold">Weight <input type="number" min="1" className="input inline w-20 py-2" defaultValue={o.weight} onBlur={(e) => save(o, { weight: Number(e.target.value) || 1 })} /></label>
            <span className="muted">{o.views} views</span>
          </div>
        </div>
      ))}
    </div>
  )
}

function StripeCashouts() {
  const [rows, setRows] = useState(null)
  useEffect(() => { supabase.rpc('admin_stripe_cashouts').then(({ data }) => setRows(data || [])) }, [])
  if (!rows) return null
  return (
    <div className="card">
      <p className="font-bold">Stripe cash-outs (sent automatically)</p>
      {rows.length === 0 ? <p className="muted mt-1 text-sm">None yet.</p> : (
        <ul className="mt-2 divide-y divide-neutral-200 text-sm dark:divide-neutral-700">
          {rows.map((r, i) => <li key={i} className="py-2">{when(r.created_at)} · {r.name} ({r.kind}) · {money(r.amount_cents)} · <b>{r.status === 'paid' ? 'sent' : r.status === 'failed' ? 'failed, money returned to their balance' : 'sending'}</b>{r.error ? ` · ${r.error}` : ''}</li>)}
        </ul>
      )}
    </div>
  )
}

function GiftCashouts({ balances }) {
  const [rows, setRows] = useState(null)
  const [msg, setMsg] = useState(null)
  useEffect(() => { supabase.rpc('admin_gift_cashouts').then(({ data }) => setRows(data || [])) }, [])
  async function taxForm() {
    const code = prompt('Holder number (like 5473) whose tax form (W-9) you collected:')
    const h = (balances || []).find((x) => String(x.holder_code) === String(code).trim())
    if (!h) return setMsg('Holder not found in the list above.')
    const { error } = await supabase.rpc('admin_set_tax_form', { p_holder: h.id, p_on: true })
    setMsg(error ? error.message : `Tax form marked on file for ${h.first_name}. They can cash out past $2,000 this year.`)
  }
  if (!rows) return null
  return (
    <div className="card space-y-2">
      <p className="font-bold">Holder cash-out links (Tremendous)</p>
      <p className="muted text-sm">Holders who reach $2,000 in a year need a tax form (W-9) on file before cashing out more. Collect it, then mark it here.</p>
      <button className="btn-outline py-2" onClick={taxForm}>Mark a holder's tax form on file</button>
      {msg && <Notice>{msg}</Notice>}
      {rows.length === 0 ? <p className="muted text-sm">None yet.</p> : (
        <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-700">
          {rows.map((r, i) => <li key={i} className="py-2">{when(r.created_at)} · {r.name} · {money(r.amount_cents)} · <b>{r.status === 'sent' ? 'link sent' : r.status === 'failed' ? 'failed, money returned' : 'making'}</b>{r.error ? ` · ${r.error}` : ''}</li>)}
        </ul>
      )}
    </div>
  )
}

function Payouts() {
  const [o, setO] = useState(null)
  const [paid, loadPaid] = useTable('payouts')
  const [err, setErr] = useState(null)
  const load = () => supabase.rpc('admin_overview').then(({ data }) => setO(data))
  useEffect(() => { load() }, [])
  async function pay(h) {
    const amt = prompt(`Pay ${h.first_name} how much? Balance ${money(h.balance_cents)}`, (h.balance_cents / 100).toFixed(2))
    if (!amt) return
    const method = prompt('How? (Cash App, cash, partner pickup, other)', 'Cash App') || 'other'
    const note = prompt('Note (optional)', '') || ''
    const { error } = await supabase.rpc('admin_record_payout', { p_holder: h.id, p_cents: Math.round(Number(amt) * 100), p_method: method, p_note: note })
    setErr(error?.message || null); load(); loadPaid()
  }
  async function cashPaid(h) {
    const amt = prompt(`Cash paid to ${h.first_name}. How much? Balance ${money(h.balance_cents)}`, (h.balance_cents / 100).toFixed(2))
    if (!amt) return
    const cents = Math.round(Number(amt) * 100)
    if (!(cents > 0)) return setErr('Type an amount like 10.00')
    if (!confirm(`Mark ${money(cents)} as paid in cash to ${h.first_name}? Their balance goes down by that much.`)) return
    const { error } = await supabase.rpc('admin_record_payout', { p_holder: h.id, p_cents: cents, p_method: 'cash', p_note: 'cash on the spot' })
    setErr(error?.message || null); load(); loadPaid()
  }
  async function undoPayout(p) {
    if (!confirm(`Undo this ${money(p.amount_cents)} payout? The money goes back on the holder's balance.`)) return
    const { error } = await supabase.rpc('admin_undo_payout', { p_payout: p.id })
    setErr(error?.message || null); load(); loadPaid()
  }
  if (!o) return <Spinner />
  return (
    <div className="space-y-4">
      <AdminPayoutQueue />
      <p className="muted pt-4">Holders ask to cash out to Cash App or Venmo (they show up in the Payout Queue above) or use Stripe (sent automatically). For anyone with no phone or app, pay by hand, then record it below.</p>
      <StripeCashouts />
      {err && <Notice kind="error">{err}</Notice>}
      {o.balances.length === 0 && <p className="muted">Nobody has a balance yet.</p>}
      {o.balances.map((h) => (
        <div key={h.id} className="card flex items-center justify-between"><span className="font-bold">{h.first_name} #{h.holder_code} · {money(h.balance_cents)}</span><span className="flex gap-2"><button className="btn-orange py-2" onClick={() => cashPaid(h)}>Cash paid</button><button className="btn-outline py-2" onClick={() => pay(h)}>Other</button></span></div>
      ))}
      <div className="card"><p className="font-bold">Past payouts</p><ul className="mt-2 divide-y divide-neutral-200 text-sm dark:divide-neutral-700">{(paid || []).map((p) => (
        <li key={p.id} className="flex items-center justify-between gap-2 py-2">
          <span>{when(p.created_at)} · {money(p.amount_cents)} · {p.method} {p.note}{p.undone ? ' · undone' : ''}</span>
          {!p.undone && p.method !== 'stripe' && <button className="btn-outline px-3 py-1 text-sm" onClick={() => undoPayout(p)}>Undo</button>}
        </li>))}</ul></div>
    </div>
  )
}

function Scans() {
  const [rows] = useTable('scans')
  const [flags, loadFlags] = useTable('fraud_flags')
  async function resolve(f) { await supabase.from('fraud_flags').update({ resolved: true }).eq('id', f.id); loadFlags() }
  if (!rows) return <Spinner />
  return (
    <div className="space-y-4">
      {(flags || []).filter((f) => !f.resolved).map((f) => (
        <div key={f.id} className="card flex items-center justify-between"><span className="text-sm"><b>Flag:</b> {f.reason} · {when(f.created_at)}</span><button className="btn-outline py-2" onClick={() => resolve(f)}>Mark reviewed</button></div>
      ))}
      <div className="card overflow-x-auto">
        <table className="w-full text-left text-sm">
          <thead><tr className="muted"><th className="py-1">When</th><th>Status</th><th>Paid by</th><th>Holder got</th></tr></thead>
          <tbody>{rows.slice(0, 200).map((s) => <tr key={s.id} className="border-t border-neutral-200 dark:border-neutral-700"><td className="py-1">{when(s.created_at)}</td><td>{s.status === 'OZA' ? 'OZA (Outside Zone Area)' : s.status}</td><td>{s.paid_by}</td><td>{money(s.holder_cents)}</td></tr>)}</tbody>
        </table>
      </div>
    </div>
  )
}

function Supporters() {
  const [rows] = useTable('supporter_plans')
  const [codes, loadCodes] = useTable('referral_codes')
  const [code, setCode] = useState('')
  if (!rows) return <Spinner />
  const real = rows.filter((r) => r.status !== 'pending')
  async function addCode() { if (!code.trim()) return; await supabase.from('referral_codes').insert({ code: code.trim().toUpperCase().replace(/\s+/g, ''), label: code.trim() }); setCode(''); loadCodes() }
  async function editCode(c) { const label = prompt(`Who is code ${c.code} for? (a note for you)`, c.label || ''); if (label === null) return; await supabase.from('referral_codes').update({ label }).eq('code', c.code); loadCodes() }
  async function toggleCode(c) { await supabase.from('referral_codes').update({ active: !c.active }).eq('code', c.code); loadCodes() }
  async function delCode(c) { if (confirm(`Delete code ${c.code}? Supporters who used it keep their plans.`)) { await supabase.from('referral_codes').delete().eq('code', c.code); loadCodes() } }
  return (
    <div className="space-y-4">
      <div className="card space-y-2">
        <p className="font-bold">Referral codes (add ?ref=CODE to the /support link to track who signed people up)</p>
        <div className="flex gap-2"><input className="input" placeholder="JERMAINE" value={code} onChange={(e) => setCode(e.target.value)} /><button className="btn-orange" onClick={addCode}>Add</button></div>
        <ul className="divide-y divide-neutral-200 text-sm dark:divide-neutral-700">{(codes || []).map((c) => (
          <li key={c.code} className="flex flex-wrap items-center justify-between gap-2 py-2">
            <span><b>{c.code}</b>{c.label && c.label.toUpperCase() !== c.code ? ` (${c.label})` : ''}{c.active ? '' : ' (off)'}: {real.filter((r) => (r.referral_code || '').toUpperCase() === c.code).length} supporters · {window.location.origin}/support?ref={c.code}</span>
            <span className="flex gap-2"><button className="btn-black px-3 py-1 text-sm" onClick={() => editCode(c)}>Edit</button><button className="btn-outline px-3 py-1 text-sm" onClick={() => toggleCode(c)}>{c.active ? 'Turn off' : 'Turn on'}</button><button className="btn-outline px-3 py-1 text-sm" onClick={() => delCode(c)}>Delete</button></span>
          </li>))}</ul>
      </div>
      {real.length === 0 && <p className="muted">No supporters yet.</p>}
      {real.map((r) => <div key={r.id} className="card text-sm"><b>{r.first_name || r.email || 'Supporter'}</b> · {r.plan_type === 'weekly' ? `${money(r.amount_cents)}/week × ${r.weeks}` : `${money(r.amount_cents)} once`} · {r.payments_made} paid · {r.status}{r.referral_code ? ` · ref ${r.referral_code}` : ''}</div>)}
    </div>
  )
}

function Settings() {
  const [rows, load] = useTable('settings', 'key')
  const [msg, setMsg] = useState(null)
  if (!rows) return <Spinner />
  async function save(r, raw) {
    let value
    try { value = JSON.parse(raw) } catch { value = raw }
    const { error } = await supabase.from('settings').update({ value, updated_at: new Date().toISOString() }).eq('key', r.key)
    setMsg(error ? { k: 'error', t: error.message } : { k: 'ok', t: `Saved ${r.key}` }); load()
  }
  return (
    <div className="space-y-2">
      <p className="muted">Money is in cents (50 = $0.50). Text goes in quotes. Changes save when you click away from a box.</p>
      {msg && <Notice kind={msg.k}>{msg.t}</Notice>}
      {[...rows].sort((a, b) => a.key.localeCompare(b.key)).map((r) => (
        <label key={r.key} className="card block">
          <span className="text-sm font-bold">{r.key}</span>
          <input className="input mt-1" defaultValue={JSON.stringify(r.value)} onBlur={(e) => e.target.value !== JSON.stringify(r.value) && save(r, e.target.value)} />
        </label>
      ))}
    </div>
  )
}

function PartnersTab() { return <div className="space-y-4"><AdminPartners /><AdminAssociations /><AdminSponsors /></div> }

export default function Admin() {
  const session = useSession()
  const [isAdmin, setIsAdmin] = useState(undefined)
  const [params, setParams] = useSearchParams()
  const startTab = TABS.includes(params.get('tab')) ? params.get('tab') : 'Overview'
  const [tab, setTabState] = useState(startTab)
  const setTab = (t) => { setTabState(t); setParams(t === 'Overview' ? {} : { tab: t }, { replace: true }) }
  const nav = useNavigate()
  useEffect(() => { if (session) supabase.rpc('is_admin').then(({ data }) => setIsAdmin(!!data)) }, [session])
  const [waitingCount, setWaitingCount] = useState(0)
  useEffect(() => {
    if (!isAdmin) return
    const check = () => supabase.from('cashout_requests').select('id', { count: 'exact', head: true }).in('status', ['waiting', 'review']).then(({ count }) => setWaitingCount(count || 0))
    check(); const t = setInterval(check, 60000); return () => clearInterval(t)
  }, [isAdmin, tab])
  // Not an admin? Send them straight to their own page (business, holder, etc.).
  useEffect(() => { if (session && isAdmin === false) homeFor(session.user).then((p) => p && p !== '/admin' && nav(p, { replace: true })).catch(() => {}) }, [session, isAdmin]) // eslint-disable-line
  if (session === undefined) return <Spinner />
  if (!session) return <div className="px-4 py-8"><AuthBox title="Admin log in" redirectPath="/admin" allowSignup={false} /></div>
  if (isAdmin === undefined) return <Spinner />
  if (!isAdmin) return (
    <div className="mx-auto max-w-md px-4 py-16 text-center">
      <h1 className="h2">You're logged in</h1>
      <p className="muted mt-2">{session.user.email} doesn't have admin access. Where do you want to go?</p>
      <div className="mt-6 grid gap-3">
        <Link to="/holder" className="btn-orange">I'm a holder</Link>
        <Link to="/advertise" className="btn-black">I'm a business</Link>
        <button onClick={() => supabase.auth.signOut()} className="btn-outline">Log out</button>
      </div>
    </div>
  )
  const C = { Overview, Messages: AdminMessages, Ambassadors: AdminAmbassadors, Holders, Starters: AdminStarters, 'Shop starters': AdminShopStarters, 'Kindness cards': AdminKindness, 'Tribute cards': AdminTribute, 'Daily Dose': AdminDose, Heroes: AdminChampions, Creators: AdminCreators, Posts: AdminPosts, Updates, Zones, Ads, Spotlights: AdminSpotlights, Tonight: AdminTonight, 'Gift Tree': AdminGiftTree, Nonprofits, Partners: PartnersTab, 'Ad emails': AdminAdEmails, Workplaces: AdminWorkplaces, Schools: AdminSchools, Fund, 'House messages': HouseMessages, Openers, Payouts, Scans, 'Location data': LocationData, Supporters, Settings }[tab]
  return (
    <div className="mx-auto max-w-5xl px-4 py-6">
      <div className="no-print mb-3 grid grid-cols-2 gap-2 sm:grid-cols-4 lg:grid-cols-7">
        {GROUPS.map(([name, icon, tabs]) => {
          const on = groupOf(tab)[0] === name
          return (
            <button key={name} onClick={() => setTab(tabs[0])} className={`rounded-xl px-3 py-3 text-left font-extrabold ${on ? 'bg-orange text-ink' : 'bg-neutral-100 dark:bg-neutral-800'}`}>
              <span className="mr-1">{icon}</span>{name}{name === 'Money' && waitingCount > 0 ? ` (${waitingCount})` : ''}
            </button>
          )
        })}
      </div>
      {groupOf(tab)[2].length > 1 && (
        <div className="no-print mb-5 flex gap-2 overflow-x-auto pb-1">
          {groupOf(tab)[2].map((t) => <button key={t} onClick={() => setTab(t)} className={`shrink-0 rounded-lg px-3 py-2 text-sm font-bold ${tab === t ? 'bg-black text-white dark:bg-white dark:text-black' : 'bg-neutral-100 dark:bg-neutral-800'}`}>{t}{t === 'Payouts' && waitingCount > 0 ? ` (${waitingCount})` : ''}</button>)}
        </div>
      )}
      {waitingCount > 0 && tab !== 'Payouts' && tab !== 'Overview' && <button className="no-print mb-4 w-full rounded-xl bg-orange p-3 text-left font-bold text-black" onClick={() => setTab('Payouts')}>💸 {waitingCount} cash-out{waitingCount === 1 ? '' : 's'} waiting to be paid. Tap to open.</button>}
      <C goTo={(t) => { setTab(t); window.scrollTo(0, 0) }} />
    </div>
  )
}
