import { useEffect, useState } from 'react'
import { supabase } from '../lib/supabase'

const DOW = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday']
const hourLabel = (h) => `${h % 12 === 0 ? 12 : h % 12}${h < 12 ? 'am' : 'pm'}`
const ymd = (d) => d.toISOString().slice(0, 10)
const ago = (n) => { const d = new Date(); d.setDate(d.getDate() - n); return ymd(d) }

function csv(r) {
  const out = ['section,area,group,scans']
  r.areas.forEach((a) => out.push(`total,"${a.area}",all,${a.scans}`))
  r.by_area_hour.forEach((a) => out.push(`hour,"${a.area}",${hourLabel(a.hour)},${a.scans}`))
  r.by_area_weekday.forEach((a) => out.push(`weekday,"${a.area}",${DOW[a.dow]},${a.scans}`))
  return out.join('\n')
}

// Area foot traffic summary for sharing with a buyer. Counts only, no exact spots. Only holders who opted in to the location pool.
export default function AreaTrafficReport() {
  const [from, setFrom] = useState(ago(30))
  const [to, setTo] = useState(ymd(new Date()))
  const [r, setR] = useState(undefined)
  const [err, setErr] = useState(null)
  useEffect(() => {
    setR(undefined); setErr(null)
    supabase.rpc('admin_area_traffic_report', { p_from: from || null, p_to: to || null }).then(({ data, error }) => { if (error) setErr(error.message); setR(data || null) })
  }, [from, to])

  function download() {
    const a = document.createElement('a')
    a.href = URL.createObjectURL(new Blob([csv(r)], { type: 'text/csv' }))
    a.download = `area-traffic-${from}-to-${to}.csv`
    a.click(); URL.revokeObjectURL(a.href)
  }

  return (
    <div className="card space-y-3">
      <h2 className="h2">Area traffic report (for buyers)</h2>
      <p className="muted text-sm">Counts by area, hour and weekday. No exact spots, no names. Only scans from holders who joined the location pool. Groups smaller than 3 are hidden.</p>
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="block"><span className="label">From</span><input type="date" className="input" value={from} onChange={(e) => setFrom(e.target.value)} /></label>
        <label className="block"><span className="label">To</span><input type="date" className="input" value={to} onChange={(e) => setTo(e.target.value)} /></label>
      </div>
      {err && <p className="text-sm font-bold text-red-700">{err}</p>}
      {r === undefined && !err && <p className="muted">Loading…</p>}
      {r && (
        <>
          <p><b>{r.total_scans}</b> scans from pool holders in this range{r.hidden_scans > 0 ? `, ${r.hidden_scans} hidden because their group is too small` : ''}.</p>
          {r.areas.length === 0 ? <p className="muted text-sm">Nothing big enough to show yet. It fills in as holders join the pool and scans grow.</p> : (
            <>
              <table className="w-full text-left text-sm"><thead><tr><th className="py-1">Area</th><th className="text-right">Scans</th><th className="text-right">People</th><th className="text-right">Busiest hour</th></tr></thead><tbody>
                {r.areas.map((a) => {
                  const best = r.by_area_hour.filter((x) => x.area === a.area).sort((x, y) => y.scans - x.scans)[0]
                  return <tr key={a.area} className="border-t"><td className="py-1.5">{a.area}</td><td className="text-right font-bold">{a.scans}</td><td className="text-right">{a.people}</td><td className="text-right">{best ? hourLabel(best.hour) : 'n/a'}</td></tr>
                })}
              </tbody></table>
              <button type="button" className="btn-black w-full" onClick={download}>Download spreadsheet</button>
            </>
          )}
        </>
      )}
    </div>
  )
}
