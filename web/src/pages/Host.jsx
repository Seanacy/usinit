import { useEffect, useRef, useState } from 'react'
import QRCode from 'qrcode'
import { supabase, uploadPhoto, useSession } from '../lib/supabase'
import AuthBox from '../components/AuthBox'
import { Notice, Spinner } from '../components/Layout'
import { KindnessCard, KindnessMessage, Swatches } from '../components/KindnessParts'
import { FontSelect, MessageFields, Section, readLinks } from '../components/MessageFields'
import { CARD_COLORS, FONTS, PAGE_COLORS, QR_COLORS, QR_SIZES, cleanLink, kindShareUrl, renderCardPng, shrinkPhoto } from '../lib/kindness'

// /host: Host sign in, Become a Host, and the Host's account page.
export default function Host() {
  const session = useSession()
  const [newHere, setNewHere] = useState(false)
  if (session === undefined) return <Spinner />
  if (!session) {
    return (
      <div className="mx-auto max-w-md space-y-4 px-4 py-10">
        {newHere ? (
          <>
            <AuthBox key="up" title="Become a Host" intro="Sign up to get your own kindness QR code. Print it and put it up anywhere. You write the message people see." allowSignup={false} startMode="signup" noPhone redirectPath="/host" />
            <button type="button" className="mx-auto block font-bold underline" onClick={() => setNewHere(false)}>Already a Host? Sign in</button>
          </>
        ) : (
          <>
            <AuthBox key="in" title="Host sign in" intro="Sign in to change your kindness message." allowSignup={false} startMode="login" noPhone redirectPath="/host" />
            <div className="card text-center">
              <p className="font-bold">New here?</p>
              <p className="muted mt-1 text-sm">Get your own kindness QR code to print and put up anywhere.</p>
              <button type="button" className="btn-orange mt-3 w-full" onClick={() => setNewHere(true)}>Become a Host</button>
            </div>
          </>
        )}
      </div>
    )
  }
  return <HostHome session={session} />
}

function HostHome({ session }) {
  const [places, setPlaces] = useState(null)
  const [pick, setPick] = useState(0)
  const [adding, setAdding] = useState(false)
  const load = async (selectId) => {
    const { data } = await supabase.rpc('host_my_places')
    const list = data || []
    setPlaces(list)
    if (selectId) { const i = list.findIndex((p) => p.id === selectId); if (i >= 0) setPick(i) }
  }
  useEffect(() => { load() }, [])
  if (!places) return <Spinner />
  if (!places.length || adding) {
    return <MakePlace first={!places.length} onCancel={() => setAdding(false)} onDone={(id) => { setAdding(false); load(id) }} />
  }
  const p = places[Math.min(pick, places.length - 1)]
  return (
    <div className="mx-auto max-w-md space-y-4 px-4 py-6">
      <div className="flex items-center justify-between">
        <div><p className="text-sm font-bold uppercase tracking-wide text-orange">Host</p><p className="text-sm muted">{session.user.email}</p></div>
        <button type="button" className="text-sm font-bold underline" onClick={() => supabase.auth.signOut()}>Sign out</button>
      </div>
      {places.length > 1 && (
        <select className="input" value={pick} onChange={(e) => setPick(Number(e.target.value))} aria-label="Pick a place">
          {places.map((x, i) => <option key={x.id} value={i}>{x.business_name}</option>)}
        </select>
      )}
      <PlaceEditor key={p.id} place={p} userId={session.user.id} onSaved={() => load(p.id)} />
      <button type="button" className="btn-outline w-full" onClick={() => setAdding(true)}>+ Add another place</button>
    </div>
  )
}

function MakePlace({ first, onDone, onCancel }) {
  const [f, setF] = useState({ name: '', business: '' })
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  async function go(e) {
    e.preventDefault(); setErr(null)
    if (f.business.trim().length < 2) return setErr('Type your business name.')
    setBusy(true)
    const { data, error } = await supabase.rpc('create_my_kindness_place', { p_name: f.name, p_business: f.business })
    setBusy(false)
    if (error) return setErr(error.message)
    onDone(data?.id)
  }
  return (
    <form onSubmit={go} className="mx-auto max-w-md space-y-4 px-4 py-10">
      <h1 className="h1">{first ? 'Make your kindness code' : 'Add another place'}</h1>
      <p className="text-lg">You get your own QR code to print. People who scan it see your kind message.</p>
      <div className="card space-y-3">
        <label className="block"><span className="label">Business name</span>
          <input className="input text-lg" maxLength={30} value={f.business} onChange={(e) => setF({ ...f, business: e.target.value })} placeholder="Brownie's Barbershop" /></label>
        <label className="block"><span className="label">Your name (shows under your message)</span>
          <input className="input text-lg" maxLength={30} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} placeholder="Marcus, owner" /></label>
        {err && <Notice kind="error">{err}</Notice>}
        <button className="btn-orange w-full py-4 text-lg" disabled={busy}>{busy ? 'Making it…' : 'Make my code'}</button>
        {!first && <button type="button" className="btn-outline w-full" onClick={onCancel}>Cancel</button>}
      </div>
    </form>
  )
}

const PAGE_KEYS = ['business_name', 'biz_color', 'biz_font', 'message', 'links', 'msg_font', 'said_by', 'by_font', 'fade']
const CARD_KEYS = ['card_text', 'card_font', 'card_color', 'scan_font', 'scan_color', 'url_color', 'qr_color', 'qr_size']


// Shows the printed card smaller so it can stay pinned on screen while you edit it.
function PinnedCard({ children }) {
  const ref = useRef(null)
  const [h, setH] = useState(320)
  useEffect(() => {
    if (!ref.current) return undefined
    const ro = new ResizeObserver(() => setH(ref.current.offsetHeight || 320))
    ro.observe(ref.current)
    return () => ro.disconnect()
  }, [])
  const k = Math.min(0.62, 250 / h)
  return (
    <div className="overflow-hidden" style={{ height: Math.round(h * k) }}>
      <div ref={ref} style={{ transform: `scale(${k})`, transformOrigin: 'top center' }}>{children}</div>
    </div>
  )
}

function PlaceEditor({ place, userId, onSaved }) {
  const [d, setD] = useState(place)
  const [msg, setMsg] = useState(null)
  const [busy, setBusy] = useState(false)
  const [printing, setPrinting] = useState(false)
  const [cardOpen, setCardOpen] = useState('sentence')
  const set = (k, v) => setD((x) => ({ ...x, [k]: v }))
  const url = kindShareUrl(place.code)

  async function save(keys, ok) {
    setMsg(null); setBusy(true)
    const p = Object.fromEntries(keys.map((k) => [k, d[k]]))
    if (keys.includes('links')) {
      const r = readLinks(d)
      if (r.error) { setBusy(false); return setMsg({ kind: 'error', text: r.error }) }
      p.links = r.links
    }
    const { error } = await supabase.rpc('host_save_place', { p_id: place.id, p })
    setBusy(false)
    if (error) return setMsg({ kind: 'error', text: error.message })
    setMsg({ kind: 'ok', text: ok }); onSaved()
  }

  async function addPhoto(e) {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setMsg(null); setBusy(true)
    try {
      const small = await shrinkPhoto(file)
      const photo = await uploadPhoto(small, userId)
      const { error } = await supabase.rpc('host_save_place', { p_id: place.id, p: { photo_url: photo } })
      if (error) throw error
      set('photo_url', photo); setMsg({ kind: 'ok', text: 'Photo added.' }); onSaved()
    } catch (err) { setMsg({ kind: 'error', text: err.message || 'That photo did not upload. Try a different one.' }) }
    setBusy(false)
  }
  async function removePhoto() {
    setBusy(true)
    const { error } = await supabase.rpc('host_save_place', { p_id: place.id, p: { photo_url: null } })
    setBusy(false)
    if (error) return setMsg({ kind: 'error', text: error.message })
    set('photo_url', null); setMsg({ kind: 'ok', text: 'Photo removed.' }); onSaved()
  }

  async function downloadQr() {
    const blob = await renderCardPng(d, place.code, d.qr_size)
    const name = `kindness-${place.code}.png`
    const file = new File([blob], name, { type: 'image/png' })
    try {
      // On phones this opens the share sheet, which has "Save Image" and "Save to Files".
      if (navigator.canShare && navigator.canShare({ files: [file] })) { await navigator.share({ files: [file] }); return }
    } catch (e) { if (e && e.name === 'AbortError') return }
    const href = URL.createObjectURL(blob)
    const a = document.createElement('a'); a.href = href; a.download = name
    document.body.appendChild(a); a.click(); a.remove()
    setTimeout(() => URL.revokeObjectURL(href), 10000)
  }
  const copy = () => { try { navigator.clipboard.writeText(url); setMsg({ kind: 'ok', text: 'Link copied.' }) } catch { /* off */ } }

  if (printing) return <PrintCard d={d} code={place.code} onBack={() => setPrinting(false)} />

  const page = { business: d.business_name, message: d.message, said_by: d.said_by, photo: d.photo_hidden ? null : d.photo_url, fade: d.fade, biz_font: d.biz_font, msg_font: d.msg_font, by_font: d.by_font, biz_color: d.biz_color, links: (d.links || []).map((l) => ({ t: l.t, u: cleanLink(l.u) })), hidden: false }
  return (
    <div className="space-y-4">
      <div className="grid grid-cols-3 gap-3 text-center">
        <div className="card"><p className="text-3xl font-black">{Math.max(0, (place.scans || 0) - (place.link_scans || 0))}</p><p className="muted text-sm">QR scans</p></div>
        <div className="card"><p className="text-3xl font-black">{place.link_scans || 0}</p><p className="muted text-sm">Link opens</p></div>
        <div className="card"><p className="text-3xl font-black">{place.scans_7d}</p><p className="muted text-sm">Last 7 days</p></div>
      </div>
      {place.hidden && <Notice kind="error">Us In It hid your message. Contact us if you think that's a mistake.</Notice>}
      {!place.hidden && place.photo_hidden && <Notice kind="error">Us In It hid your photo. Contact us if you think that's a mistake.</Notice>}

      <div className="space-y-4">
      <div className="sticky top-16 z-20 -mx-4 bg-white px-4 pb-2 pt-2 dark:bg-ink"><KindnessMessage d={page} preview compact /></div>

      <div className="card space-y-4">
        <h2 className="h2">Your message page</h2>
        <MessageFields d={d} set={set} busy={busy} addPhoto={addPhoto} removePhoto={removePhoto} />
        <button type="button" className="btn-orange w-full py-3" disabled={busy} onClick={() => save(PAGE_KEYS, 'Saved. Your page is updated.')}>{busy ? 'Saving…' : 'Save my message page'}</button>
      </div>
      </div>

      <div className="card space-y-4">
        <h2 className="h2">Your printed card</h2>
        <div className="sticky top-16 z-20 -mx-5 border-b border-neutral-200 bg-white px-5 pb-2 pt-2 dark:border-neutral-700 dark:bg-neutral-900">
          <PinnedCard><KindnessCard d={d} code={place.code} size={d.qr_size} /></PinnedCard>
        </div>
        <div className="space-y-3">
          <Section id="sentence" title="Top sentence" open={cardOpen} setOpen={setCardOpen}>
            <label className="block" htmlFor="ct"><span className="label">Top sentence <span className="muted font-normal">({(d.card_text || '').length}/40)</span></span>
              <input id="ct" className="input text-lg" maxLength={40} value={d.card_text || ''} onChange={(e) => set('card_text', e.target.value)} /></label>
            <div><label className="label" htmlFor="cf">Sentence font</label><FontSelect id="cf" value={d.card_font} onChange={(v) => set('card_font', v)} /></div>
            <div><span className="label">Sentence color</span><Swatches list={CARD_COLORS} value={d.card_color} onPick={(c) => set('card_color', c)} label="Sentence color" /></div>
          </Section>
          <Section id="scan" title={'"Scan." word'} open={cardOpen} setOpen={setCardOpen}>
            <div className="rounded-xl bg-neutral-100 p-3 text-sm dark:bg-neutral-800">🔒 The word "Scan." is locked. You can change its font and color.</div>
            <div><label className="label" htmlFor="sf">"Scan." font</label><FontSelect id="sf" value={d.scan_font} onChange={(v) => set('scan_font', v)} /></div>
            <div><span className="label">"Scan." color</span><Swatches list={CARD_COLORS} value={d.scan_color} onPick={(c) => set('scan_color', c)} label="Scan color" /></div>
          </Section>
          <Section id="url" title="usinit.com color" open={cardOpen} setOpen={setCardOpen}>
            <div className="rounded-xl bg-neutral-100 p-3 text-sm dark:bg-neutral-800">🔒 usinit.com is locked. You can change its color.</div>
            <div><span className="label">usinit.com color</span><Swatches list={CARD_COLORS} value={d.url_color} onPick={(c) => set('url_color', c)} label="Website color" /></div>
          </Section>
          <Section id="qr" title="QR code" open={cardOpen} setOpen={setCardOpen}>
            <div><span className="label">QR code color <span className="muted font-normal">(dark colors scan best)</span></span><Swatches list={QR_COLORS} value={d.qr_color} onPick={(c) => set('qr_color', c)} label="QR code color" /></div>
            <div>
              <span className="label">QR code size</span>
              <div className="grid grid-cols-3 gap-2">
                {QR_SIZES.map(([k, n]) => <button key={k} type="button" aria-pressed={d.qr_size === k} onClick={() => set('qr_size', k)} className={`rounded-xl border-2 py-2 font-bold ${d.qr_size === k ? 'border-orange bg-orange/15' : 'border-neutral-300 dark:border-neutral-600'}`}>{n}</button>)}
              </div>
            </div>
          </Section>
        </div>
        <button type="button" className="btn-orange w-full py-3" disabled={busy} onClick={() => save(CARD_KEYS, 'Saved. Your card is updated.')}>{busy ? 'Saving…' : 'Save my card'}</button>
        <div className="grid grid-cols-2 gap-2">
          <button type="button" className="btn-black py-3" onClick={() => setPrinting(true)}>🖨️ Print card</button>
          <button type="button" className="btn-outline py-3" onClick={downloadQr}>⬇️ Save card image</button>
        </div>
      </div>

      {msg && <Notice kind={msg.kind}>{msg.text}</Notice>}

      <div className="card space-y-2">
        <p className="font-bold">Your link</p>
        <p className="break-all text-sm">{url}</p>
        <button type="button" className="btn-outline w-full py-2" onClick={copy}>Copy link</button>
      </div>
    </div>
  )
}

function PrintCard({ d, code, onBack }) {
  return (
    <div>
      <div className="no-print mx-auto mb-4 grid max-w-md grid-cols-2 gap-2 px-4">
        <button type="button" className="btn-outline py-3" onClick={onBack}>← Back</button>
        <button type="button" className="btn-orange py-3" onClick={() => window.print()}>Print</button>
      </div>
      <style>{'@page { size: letter; margin: 0.5in } * { -webkit-print-color-adjust: exact; print-color-adjust: exact }'}</style>
      <KindnessCard d={d} code={code} size={d.qr_size} inches />
    </div>
  )
}
