import { VIBES } from '../lib/tonight'

// Pick one category for a place: Easygoing, Lively · Upbeat, or Live · Showtime · Live & Local.
export default function VibePicker({ value, onChange }) {
  return (
    <div>
      <p className="text-sm font-bold">Category</p>
      <div className="mt-1 grid gap-2">
        {Object.entries(VIBES).map(([v, x]) => (
          <button key={v} type="button" aria-pressed={value === v} onClick={() => onChange(v)}
            className={`rounded-xl border-2 p-2 text-left ${value === v ? 'border-orange bg-orange/20' : 'border-neutral-300 bg-white dark:border-neutral-600 dark:bg-neutral-700'}`}>
            <span className="font-extrabold">{x.emoji} {x.label}</span>
            <span className="block text-xs text-neutral-500">{x.hint}</span>
          </button>
        ))}
      </div>
    </div>
  )
}
