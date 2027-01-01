// Remember an association's ?assoc= code for 30 days so shops that sign up are counted under it. Tracking only.
const KEY = 'usinit_assoc'
export function captureAssoc(search) {
  try {
    const r = new URLSearchParams(search).get('assoc')
    if (r && /^[A-Za-z0-9]{4,12}$/.test(r)) localStorage.setItem(KEY, JSON.stringify({ r: r.toUpperCase(), t: Date.now() }))
  } catch { /* storage off */ }
}
export function getAssoc() {
  try {
    const v = JSON.parse(localStorage.getItem(KEY) || 'null')
    if (v && Date.now() - v.t < 30 * 86400000) return v.r
  } catch { /* storage off */ }
  return ''
}
