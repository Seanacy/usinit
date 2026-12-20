import { useEffect, useState } from 'react'
import { Link, useParams } from 'react-router-dom'
import { supabase, uploadPhoto, useSession } from '../lib/supabase'
import AuthBox from '../components/AuthBox'
import { Notice, Spinner } from '../components/Layout'
import { KindnessHouse, KindnessMessage } from '../components/KindnessParts'
import { MessageFields, readLinks } from '../components/MessageFields'
import { DEFAULT_MESSAGE, cleanLink, kindUrl, shrinkPhoto } from '../lib/kindness'

// /k/:code is what the QR code opens.
//  - Nobody has claimed the code: the first person to scan it claims it (sign up, then name the place).
//  - Claimed: everyone sees the Host's message, with a small "Host sign in" link in the corner.
export default function KindnessScan() {
  const { code: raw } = useParams()
  const code = String(raw || '').toUpperCase()
  const [d, setD] = useState(null)
  useEffect(() => { setD(null); supabase.rpc('kindness_page', { p_code: code }).then(({ data }) => setD(data || { status: 'none' })) }, [code])
  if (!d) return <div className="min-h-[100dvh] bg-black" />
  if (d.status === 'none') return <div className="mx-auto max-w-md px-4 py-16 text-center"><h1 className="h2">This code wasn't found.</h1></div>
  if (d.status === 'open') return <ClaimKindness code={code} />
  return <Rotator d={d} />
}

// Every other scan (counted on this phone) shows an Us In It message first.
// Swipe left, or tap the arrow, to see the Host's message. Swipe right to come back.
function Rotator({ d }) {
  const [houseFirst] = useState(() => {
    if (!d.house) return false
    let n = 0
    try { n = Number(localStorage.getItem('kind_scans') || 0) + 1; localStorage.setItem('kind_scans', String(n)) } catch { n = Math.random() < 0.5 ? 1 : 2 }
    return n % 2 === 1
  })
  const [on, setOn] = useState(houseFirst ? 0 : 1)
  const [x0, setX0] = useState(null)
  if (!houseFirst) return <KindnessMessage d={d} />
  const end = (e) => {
    if (x0 === null) return
    const dx = e.changedTouches[0].clientX - x0
    setX0(null)
    if (dx < -50) setOn(1)
    else if (dx > 50) setOn(0)
  }
  return (
    <div className="relative min-h-[100dvh] overflow-hidden bg-black" onTouchStart={(e) => setX0(e.touches[0].clientX)} onTouchEnd={end}>
      <div className="flex w-[200%] transition-transform duration-300" style={{ transform: `translateX(${on === 0 ? 0 : -50}%)` }}>
        <div className="w-1/2"><KindnessHouse h={d.house} /></div>
        <div className="w-1/2"><KindnessMessage d={d} /></div>
      </div>
      <div className="pointer-events-none fixed inset-x-0 bottom-3 flex items-center justify-center gap-2">
        <span className={`h-2 w-2 rounded-full ${on === 0 ? 'bg-white' : 'bg-neutral-600'}`} />
        <span className={`h-2 w-2 rounded-full ${on === 1 ? 'bg-white' : 'bg-neutral-600'}`} />
      </div>
      {on === 0
        ? <button type="button" aria-label="See the Host's message" onClick={() => setOn(1)} className="fixed bottom-1 right-3 p-2 text-sm text-neutral-300">swipe ›</button>
        : <button type="button" aria-label="Back" onClick={() => setOn(0)} className="fixed bottom-1 right-3 p-2 text-sm text-neutral-300">‹ back</button>}
    </div>
  )
}


function ClaimKindness({ code }) {
  const session = useSession()
  const [d, setD] = useState({ business_name: '', biz_color: '#FF6A00', biz_font: 0, message: DEFAULT_MESSAGE, links: [], msg_font: 1, said_by: '', by_font: 1, fade: 70, photo_url: null })
  const [err, setErr] = useState(null)
  const [busy, setBusy] = useState(false)
  const [live, setLive] = useState(false)
  const [copied, setCopied] = useState(false)
  const set = (k, v) => setD((x) => ({ ...x, [k]: v }))
  const url = kindUrl(code)

  async function addPhoto(e) {
    const file = e.target.files?.[0]; e.target.value = ''
    if (!file) return
    setErr(null); setBusy(true)
    try {
      const small = await shrinkPhoto(file)
      set('photo_url', await uploadPhoto(small, session.user.id))
    } catch (x) { setErr(x.message || 'That photo did not upload. Try a different one.') }
    setBusy(false)
  }

  // Claim the code and save the whole message page in one go.
  async function claim(e) {
    e.preventDefault(); setErr(null)
    if (d.business_name.trim().length < 2) return setErr('Type your business name.')
    const r = readLinks(d)
    if (r.error) return setErr(r.error)
    setBusy(true)
    const { data, error } = await supabase.rpc('claim_kindness', { p_code: code, p_name: d.said_by, p_business: d.business_name })
    if (error) { setBusy(false); return setErr(error.message) }
    const p = { business_name: d.business_name, biz_color: d.biz_color, biz_font: d.biz_font, message: d.message, links: r.links, msg_font: d.msg_font, said_by: d.said_by, by_font: d.by_font, fade: d.fade }
    if (d.photo_url) p.photo_url = d.photo_url
    const { error: e2 } = await supabase.rpc('host_save_place', { p_id: data.id, p })
    setBusy(false)
    if (e2) return setErr(`Your code is claimed, but part of your page did not save: ${e2.message} You can fix it on your Host page.`)
    setLive(true)
  }
  const copy = () => { try { navigator.clipboard.writeText(url); setCopied(true) } catch { /* off */ } }

  const page = { business: d.business_name, message: d.message, said_by: d.said_by, photo: d.photo_url, fade: d.fade, biz_font: d.biz_font, msg_font: d.msg_font, by_font: d.by_font, biz_color: d.biz_color, links: (d.links || []).map((l) => ({ t: l.t, u: cleanLink(l.u) })), hidden: false }

  if (live) {
    return (
      <div className="min-h-[100dvh] bg-white px-4 py-10 text-ink dark:bg-ink dark:text-white">
        <div className="mx-auto max-w-md space-y-5">
          <div>
            <p className="text-sm font-bold uppercase tracking-wide text-orange">Us In It · Kindness</p>
            <h1 className="h1">You're live!</h1>
            <p className="mt-2 text-lg">Anyone who scans your QR code now sees your message.</p>
          </div>
          <KindnessMessage d={page} preview />
          <div className="card space-y-3">
            <p className="label mb-0">Your page link</p>
            <p className="break-all text-lg font-bold">{url}</p>
            <button type="button" className="btn-outline w-full py-3" onClick={copy}>{copied ? 'Link copied' : 'Copy link'}</button>
            <a href={`/k/${code}`} className="btn-orange block w-full py-3 text-center">Open my page</a>
            <Link to="/host" className="btn-outline block w-full py-3 text-center">Print my card and see my scans</Link>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="min-h-[100dvh] bg-white px-4 py-10 text-ink dark:bg-ink dark:text-white">
      <div className="mx-auto max-w-md space-y-5">
        <div>
          <p className="text-sm font-bold uppercase tracking-wide text-orange">Us In It · Kindness</p>
          <h1 className="h1">Claim your place</h1>
          <p className="mt-2 text-lg">This code is yours if you're first. Set up the kind message people see when they scan it. You can change it anytime.</p>
        </div>
        {session === undefined && <Spinner />}
        {session === null && <AuthBox title="Sign up to claim it" intro="Takes one minute. We email you a link to confirm." startMode="signup" simple noPhone redirectPath={`/k/${code}`} />}
        {session && (
          <form onSubmit={claim} className="space-y-4">
            <div className="sticky top-0 z-20 -mx-4 bg-white px-4 pb-2 pt-2 dark:bg-ink"><KindnessMessage d={page} preview compact /></div>
            <div className="card space-y-4">
              <MessageFields d={d} set={set} busy={busy} addPhoto={addPhoto} removePhoto={() => set('photo_url', null)} />
              {err && <Notice kind="error">{err}</Notice>}
              <button className="btn-orange w-full py-4 text-lg" disabled={busy}>{busy ? 'Working…' : 'Claim and go live'}</button>
            </div>
          </form>
        )}
      </div>
    </div>
  )
}
