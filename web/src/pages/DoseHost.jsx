import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import QRCode from 'qrcode'
import { deviceId, supabase, uploadPhoto, useSession } from '../lib/supabase'
import AuthBox from '../components/AuthBox'
import { Notice, Spinner } from '../components/Layout'
import { FONTS, PAGE_COLORS, cleanSocial, doseUrl, shrinkPhoto } from '../lib/kindness'
import { Swatches } from '../components/KindnessParts'
import { FontSelect } from '../components/MessageFields'
import { HostCard, React as Thumbs } from './DailyDose'

// /dose-host: post your own Daily Dose message. Sign up, write it, Us In It approves it, then it shows.
// After that this is the Host's own page: numbers, every message they have had, and a box to change it.
export default function DoseHost() {
  const session = useSession()
  const [q] = useSearchParams()
  if (session === undefined) return <Spinner />
  if (!session) return <LoggedOut q={q} />
  return <Home session={session} from={q.get('from')} />
}

// Public swipe page: locals swipe through positive messages, and the last card lets them add their own.
// Logged out: people with a Host link (?from=) go straight to sign up. Everyone else swipes first.
function LoggedOut({ q }) {
  const [signup, setSignup] = useState(!!q.get('from'))
  if (!signup) return <DoseSwipe onAdd={() => { setSignup(true); window.scrollTo(0, 0) }} />
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-10">
        <AuthBox title="Post your own positive message" intro="Sign up in one minute. You write one positive message. Us In It checks it, then it shows in the Daily Dose and you get your own link and QR." startMode="signup" simple noPhone redirectPath={`/dose-host${q.get('from') ? `?from=${encodeURIComponent(q.get('from'))}` : ''}`} />
        {q.get('from') && <Link to={`/dose/${q.get('from')}`} className="mx-auto block text-center font-bold underline">‹ Back to the Daily Dose</Link>}
    </div>
  )
}

function DoseSwipe({ onAdd }) {
  const [list, setList] = useState(null)
  const [i, setI] = useState(0)
  const [x0, setX0] = useState(null)
  const [moved, setMoved] = useState(() => { try { return localStorage.getItem('dose_swiped') === '1' } catch { return false } })
  useEffect(() => { supabase.rpc('dose_preview_all').then(({ data }) => setList(Array.isArray(data) ? data : [])) }, [])
  if (list === null) return <div className="min-h-[100dvh] bg-black" />
  if (!list.length) { onAdd(); return null }
  const total = list.length
  const onEnd = i >= total
  const learn = () => { if (!moved) { setMoved(true); try { localStorage.setItem('dose_swiped', '1') } catch { /* ignore */ } } }
  const next = () => { learn(); setI((n) => Math.min(n + 1, total)) }
  const back = () => { learn(); setI((n) => Math.max(n - 1, 0)) }
  const end = (e) => {
    if (x0 === null) return
    const dx = e.changedTouches[0].clientX - x0
    setX0(null)
    if (dx < -50) next()
    else if (dx > 50) back()
  }
  const m = list[i]
  return (
    <div className="flex min-h-[100dvh] select-none flex-col bg-black text-white" onTouchStart={(e) => setX0(e.touches[0].clientX)} onTouchEnd={end}>
      <div className="flex items-center justify-between px-5 pt-5 text-sm">
        <span className="font-extrabold tracking-wide">Us In It</span>
        <span className="font-bold text-orange-400">Daily Dose</span>
      </div>
      <div className="mx-auto w-full max-w-md px-5 pt-6 pb-10">
        <div key={i} className="animate-[fadein_.25s_ease-out]">
          {!onEnd ? (
            <div className="rounded-3xl bg-orange-600 p-6 shadow-xl">
              <p className="text-sm font-bold uppercase tracking-wide text-orange-100">A positive message</p>
              <p className="my-8 text-center text-3xl font-extrabold leading-snug">{'\u201C'}{m.message}{'\u201D'}</p>
              <p className="mb-6 text-center text-lg font-bold text-orange-100">{m.said_by}</p>
              <Thumbs house c={{ id: m.id, message: m.message, likes: m.likes, loves: m.loves }} device={deviceId()} />
            </div>
          ) : (
            <div className="rounded-3xl bg-neutral-900 p-8 text-center shadow-xl">
              <p className="text-5xl">☀️</p>
              <p className="mt-4 text-2xl font-extrabold">That's the Daily Dose.</p>
              <p className="mt-2 text-xl text-neutral-300">Want your message in it?</p>
              <button type="button" onClick={onAdd} className="mt-8 w-full rounded-full bg-orange-600 py-3 text-lg font-bold">Add yours. It's free.</button>
              <a href="instagram://app" className="mt-4 block w-full rounded-full border-2 border-white py-3 text-lg font-bold text-white">Back to Instagram</a>
              <button type="button" onClick={() => setI(0)} className="mt-4 text-sm font-bold underline text-neutral-300">Start over</button>
            </div>
          )}
        </div>
        {!onEnd && (
          <div className="mt-5">
            {!moved && i === 0 && (
              <p className="mb-3 animate-[nudge_1.4s_ease-in-out_infinite] text-center text-lg font-extrabold text-orange-400">{'\u2039'} Swipe for the next one {'\u203A'}</p>
            )}
            <button type="button" onClick={next} className="block w-full rounded-full bg-orange-600 py-4 text-xl font-extrabold text-white shadow-lg active:scale-[.98]">Next message {'\u203A'}</button>
            <div className="mt-3 flex items-center justify-between">
              <button type="button" onClick={back} disabled={i === 0} className="p-2 font-bold text-neutral-300 disabled:opacity-0">{'\u2039'} Back</button>
              <span className="text-sm font-bold text-neutral-400">{i + 1} of {total}</span>
              <button type="button" onClick={onAdd} className="p-2 text-sm font-bold text-neutral-300 underline">Add your own</button>
            </div>
          </div>
        )}
      </div>
    </div>
  )
}

function Home({ session, from }) {
  const [me, setMe] = useState(undefined)
  const load = () => supabase.rpc('dose_my').then(({ data }) => setMe(data || null))
  useEffect(() => { load() }, [])
  if (me === undefined) return <Spinner />
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-6">
      <div className="flex items-center justify-between">
        <div><p className="text-sm font-bold uppercase tracking-wide text-orange">Daily Dose Host</p><p className="muted text-sm">{session.user.email}</p></div>
        <button type="button" className="text-sm font-bold underline" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>
      {me ? <Dashboard me={me} session={session} reload={load} /> : <MessageForm session={session} first onDone={load} />}
      {from && <Link to={`/dose/${from}`} className="block text-center font-bold underline">‹ Back to the Daily Dose</Link>}
    </div>
  )
}

function Stat({ n, label }) {
  return <div className="rounded-xl bg-neutral-100 p-3 text-center dark:bg-neutral-800"><p className="text-2xl font-extrabold">{n ?? 0}</p><p className="text-xs leading-tight">{label}</p></div>
}

function MessageForm({ session, first, initial, onDone }) {
  const [f, setF] = useState({ name: initial?.name || '', photo: initial?.photo_url || initial?.photo || '', message: initial?.message || '', social: initial?.social_url || initial?.social || '' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  async function pick(e) {
    const file = e.target.files?.[0]
    if (!file) return
    setBusy(true); setMsg(null)
    try { const url = await uploadPhoto(await shrinkPhoto(file, 600), session.user.id); setF((x) => ({ ...x, photo: url })) }
    catch (err) { setMsg({ kind: 'error', text: err.message }) }
    setBusy(false)
  }
  async function save() {
    setMsg(null)
    if (!f.name.trim()) return setMsg({ kind: 'error', text: 'Type your name.' })
    if (!f.message.trim()) return setMsg({ kind: 'error', text: 'Type your kind message.' })
    setBusy(true)
    const p = { p_name: f.name, p_photo: f.photo, p_message: f.message, p_social: cleanSocial(f.social) }
    const { data, error } = await supabase.rpc(first ? 'dose_signup' : 'dose_edit', p)
    setBusy(false)
    if (error) return setMsg({ kind: 'error', text: error.message })
    if (!first && data && data.changed === false) return setMsg({ kind: 'ok', text: 'Nothing changed.' })
    setMsg({ kind: 'ok', text: first ? 'Sent! Us In It will check it. Your link and QR are below once you are in.' : 'Sent. Us In It will check it. Your old message keeps showing until then.' })
    onDone()
  }
  return (
    <div className="card space-y-3">
      <h2 className="h2">{first ? 'Write your kind message' : 'Change your message'}</h2>
      {first && <p className="text-sm">One short, kind message for people to read. Us In It checks every message before it shows.</p>}
      <label className="label" htmlFor="dn">Your name or page name</label>
      <input id="dn" className="input" maxLength={40} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Name people will see" />
      <span className="label">Photo (optional)</span>
      <div className="flex items-center gap-3">
        {f.photo ? <img src={f.photo} alt="" className="h-16 w-16 rounded-full object-cover" /> : <div className="h-16 w-16 rounded-full bg-neutral-200 dark:bg-neutral-800" />}
        <label className="btn-outline cursor-pointer py-2">{busy ? 'Working…' : f.photo ? 'Change photo' : 'Add photo'}<input type="file" accept="image/*" className="hidden" onChange={pick} /></label>
        {f.photo && <button type="button" className="text-sm underline" onClick={() => setF({ ...f, photo: '' })}>Remove</button>}
      </div>
      <label className="label" htmlFor="dm">Kind message <span className="muted font-normal">({120 - f.message.length} letters left)</span></label>
      <textarea id="dm" className="input" rows={3} maxLength={120} value={f.message} onChange={(e) => setF({ ...f, message: e.target.value })} placeholder="Example: You are doing better than you think." />
      <label className="label" htmlFor="ds">Your social link (optional, for the Follow button)</label>
      <input id="ds" className="input" autoCapitalize="none" autoCorrect="off" value={f.social} onChange={(e) => setF({ ...f, social: e.target.value })} placeholder="instagram.com/yourname" />
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      <button type="button" className="btn-orange w-full py-3" disabled={busy} onClick={save}>{busy ? 'Saving…' : first ? 'Go live' : 'Send for OK'}</button>
    </div>
  )
}


function LookEditor({ me, session, reload }) {
  const [f, setF] = useState({ bg: me.bg || '', fade: me.fade ?? 70, name_font: me.name_font ?? 0, msg_font: me.msg_font ?? 0, accent: me.accent || '#FF6A00' })
  const [busy, setBusy] = useState(false)
  const [msg, setMsg] = useState(null)
  const set = (k, v) => setF((x) => ({ ...x, [k]: v }))
  async function pickBg(e) {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setBusy(true); setMsg(null)
    try { set('bg', await uploadPhoto(await shrinkPhoto(file), session.user.id)) }
    catch (err) { setMsg({ kind: 'error', text: err.message || 'That photo did not upload. Try a different one.' }) }
    setBusy(false)
  }
  async function save() {
    setBusy(true); setMsg(null)
    const { error } = await supabase.rpc('dose_look', { p_bg: f.bg, p_fade: f.fade, p_name_font: f.name_font, p_msg_font: f.msg_font, p_accent: f.accent })
    setBusy(false)
    if (error) return setMsg({ kind: 'error', text: error.message })
    setMsg({ kind: 'ok', text: 'Saved. Your new look is live now.' })
    reload()
  }
  const card = { id: me.code, code: me.code, name: me.name, photo: me.photo, message: me.message, social: me.social, bg: me.bg_hidden ? null : f.bg, fade: f.fade, name_font: f.name_font, msg_font: f.msg_font, accent: f.accent }
  return (
    <div className="card space-y-3">
      <h2 className="h2">Make it yours</h2>
      <p className="text-sm">Pick a background picture, fonts and a color. Look changes show right away. You do not need an OK for these.</p>
      <div className="pointer-events-none"><HostCard c={card} device="preview" code={me.code} /></div>
      {me.bg_hidden && <Notice kind="error">Us In It hid your background picture. Contact us if you think that's a mistake.</Notice>}
      <span className="label">Background picture (optional)</span>
      <div className="flex gap-2">
        <label className="btn-outline flex-1 cursor-pointer py-2">{busy ? 'Working…' : f.bg ? 'Change picture' : 'Add a picture'}<input type="file" accept="image/*" className="hidden" onChange={pickBg} disabled={busy} /></label>
        {f.bg && <button type="button" className="btn-outline py-2" onClick={() => set('bg', '')} disabled={busy}>Remove</button>}
      </div>
      {f.bg && (
        <div className="flex items-center gap-3">
          <label htmlFor="dfade" className="text-sm font-bold">Fade</label>
          <input id="dfade" type="range" min={55} max={85} step={5} className="flex-1" value={f.fade} onChange={(e) => set('fade', Number(e.target.value))} />
          <span className="w-10 text-right text-sm font-bold">{f.fade}%</span>
        </div>
      )}
      <div><label className="label" htmlFor="dnf">Name font</label><FontSelect id="dnf" value={f.name_font} onChange={(v) => set('name_font', v)} /></div>
      <div><label className="label" htmlFor="dmf">Message font</label><FontSelect id="dmf" value={f.msg_font} onChange={(v) => set('msg_font', v)} /></div>
      <div><span className="label">Name and button color</span><Swatches list={PAGE_COLORS} value={f.accent} onPick={(c) => set('accent', c)} label="Name and button color" /></div>
      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}
      <button type="button" className="btn-orange w-full py-3" disabled={busy} onClick={save}>{busy ? 'Saving…' : 'Save my look'}</button>
    </div>
  )
}

function Dashboard({ me, session, reload }) {
  const url = doseUrl(me.code)
  const [copied, setCopied] = useState(false)
  const copy = () => { try { navigator.clipboard.writeText(url); setCopied(true); setTimeout(() => setCopied(false), 1500) } catch { /* off */ } }
  async function saveQr() {
    const u = await QRCode.toDataURL(url, { width: 1200, margin: 2, errorCorrectionLevel: 'M', color: { dark: '#111111', light: '#ffffff' } })
    const blob = await (await fetch(u)).blob()
    const name = `daily-dose-${me.code}.png`
    const file = new File([blob], name, { type: 'image/png' })
    try { if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return } } catch (e) { if (e && e.name === 'AbortError') return }
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = href; a.download = name; document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(href), 10000)
  }
  const msgs = me.messages || []
  const best = msgs.length > 1 ? msgs.reduce((a, m) => (m.views > (a?.views || 0) ? m : a), null) : null
  const waiting = me.pending
  return (
    <div className="space-y-4">
      {!me.approved && <Notice kind="ok">Waiting for Us In It to check your message. It shows in the Daily Dose once it is approved.</Notice>}
      {me.approved && waiting && <Notice kind="ok">Your new message is waiting for Us In It's OK. Your old one keeps showing until then.</Notice>}
      {me.approved && !me.active && <Notice kind="error">Your page is turned off. Contact Us In It if you think that's a mistake.</Notice>}
      {msgs.some((m) => m.status === 'rejected' && m.id === msgs[0]?.id) && !waiting && <Notice kind="error">Your last change was not approved. Try a different message below.</Notice>}

      <div className="card space-y-3">
        <p className="font-bold">Your numbers</p>
        <div className="grid grid-cols-3 gap-2">
          <Stat n={(me.own_views || 0) + (me.views_used || 0) + (me.scan_views || 0)} label="times your message was seen" />
          <Stat n={me.brought_in} label="people your link brought in" />
          <Stat n={me.views_used} label="seen through other Hosts" />
          <Stat n={me.scan_views || 0} label="seen in real places" />
          <Stat n={me.follows} label="Follow taps" />
          <Stat n={me.likes} label="👍 liked" />
          <Stat n={me.loves} label="👍👍 really liked" />
        </div>
        <p className="muted text-xs">The more people you bring in with your link and QR, the more other Hosts' doses show your message.</p>
      </div>

      <div className="card space-y-2">
        <p className="font-bold">Your link and QR</p>
        <p className="break-all text-sm">{url}</p>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-black py-2" onClick={copy}>{copied ? 'Copied ✓' : 'Copy link'}</button>
          <button type="button" className="btn-outline py-2" onClick={saveQr}>Save QR</button>
        </div>
        {me.approved && <Link to={`/dose/${me.code}?look=1`} className="block text-center text-sm font-bold underline">See how it looks</Link>}
      </div>

      <LookEditor key={`${me.bg || ''}|${me.accent}|${me.name_font}|${me.msg_font}|${me.fade}`} me={me} session={session} reload={reload} />

      <MessageForm key={waiting?.id || me.current_msg_id || 'x'} session={session} initial={waiting || { name: me.name, photo_url: me.photo, message: me.message, social_url: me.social }} onDone={reload} />

      <div className="card space-y-3">
        <p className="font-bold">Your messages</p>
        {msgs.map((m) => {
          const live = m.id === me.current_msg_id
          const tag = live ? ['Live', 'bg-green-600 text-white'] : m.status === 'pending' ? ['Waiting for OK', 'bg-yellow-300 text-black'] : m.status === 'rejected' ? ['Not approved', 'bg-red-600 text-white'] : ['Earlier', 'bg-neutral-300 text-black']
          return (
            <div key={m.id} className="rounded-xl border border-neutral-200 p-3 dark:border-neutral-700">
              <div className="flex flex-wrap items-center gap-2">
                <span className={`rounded-full px-2 py-0.5 text-xs font-bold ${tag[1]}`}>{tag[0]}</span>
                {best && best.id === m.id && best.views > 0 && <span className="rounded-full bg-orange px-2 py-0.5 text-xs font-bold text-white">Most seen</span>}
                <span className="muted text-xs">{new Date(m.created_at).toLocaleDateString()}</span>
              </div>
              <p className="mt-2 text-lg">{'\u201C'}{m.message}{'\u201D'}</p>
              {m.status !== 'pending' && m.status !== 'rejected' && <p className="muted mt-1 text-sm">{m.views} seen · {m.likes} 👍 · {m.loves} 👍👍</p>}
            </div>
          )
        })}
      </div>
    </div>
  )
}
