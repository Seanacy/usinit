import { useEffect, useState } from 'react'
import { useParams } from 'react-router-dom'
import { supabase } from '../lib/supabase'
import { makeCard, loadCardFonts } from '../lib/cardArt'
import { previewMessage } from '../lib/cardMessages'

// Buyer's private download page: /card/:session
// The session id is long and random, so only someone with the link can open it.
export default function CardDownload() {
  const { session } = useParams()
  const [info, setInfo] = useState(null)
  const [art, setArt] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  useEffect(() => {
    (async () => {
      const { data, error } = await supabase.rpc('card_download_info', { p_session: session, p_count: false })
      if (error || !data || data.error) { setErr(data?.error === 'not_found' ? 'We could not find this card.' : 'Something went wrong. Try again.'); return }
      setInfo(data)
      await loadCardFonts()
      setArt(makeCard({
        occasion: data.occasion, honoree: data.honoree, message: previewMessage(data.occasion, data.wording, data.honoree),
        fromName: data.from_name, qrUrl: `https://usinit.com/honor/${data.card_code}`, wording: data.wording,
      }))
    })()
  }, [session])

  async function download() {
    setBusy(true); setErr('')
    const { data, error } = await supabase.rpc('card_download_info', { p_session: session, p_count: true })
    setBusy(false)
    if (error || !data || data.error) { setErr(data?.error === 'limit_reached' ? 'You have used all 3 downloads for this card.' : 'Something went wrong. Try again.'); return }
    setInfo(data)
    for (const [name, url] of [['front', art.front], ['back', art.back]]) {
      const a = document.createElement('a')
      a.href = url
      a.download = `in-honor-of-${name}.png`
      a.click()
    }
  }

  if (err && !info) return <div className="p-6">{err}</div>
  if (!info || !art) return <div className="p-6">Loading your card...</div>

  return (
    <div className="mx-auto max-w-lg p-6 space-y-4 text-center">
      <h1 className="text-2xl font-bold">Your card is ready</h1>
      <img src={art.front} alt="Card front" className="w-full rounded" />
      <img src={art.back} alt="Card back" className="w-full rounded" />
      <p className="text-lg font-bold">{info.scans_delivered} of {info.scans_funded} scans used</p>
      <p className="muted text-sm">Downloads left: {info.downloads_left} of 3. One download saves the front and the back.</p>
      {err && <p className="text-sm text-red-600">{err}</p>}
      <button className="btn w-full" disabled={busy || info.downloads_left < 1} onClick={download}>
        {info.downloads_left < 1 ? 'No downloads left' : 'Download card (front and back)'}
      </button>
    </div>
  )
}

