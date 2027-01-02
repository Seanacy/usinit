// Card wording. Used by the card shop preview and the download page so they always match.
export function previewMessage(occasion, wording, name) {
  const n = name.trim() || 'Name'
  const lead = {
    birthday: `Happy birthday, ${n}. Love was sent into the world in your name today.`,
    mothers_day: `Happy Mother's Day, ${n}. Love was sent into the world in your name.`,
    christmas: 'This year, our gift is love sent into the world in your name.',
    wedding: 'Love was sent into the world in your names today.',
    baby: `Welcome, ${n}. Love was sent into the world in your name.`,
    anniversary: 'Another year of love, and more sent into the world in your names.',
    fathers_day: `${n}, thank you for everything you do. We sent love into the world in your name.`,
    graduation: 'Love was sent into the world in your name.',
    thank_you: `${n}, thank you. We sent love into the world in your name.`,
  }[occasion] || 'Love was sent into the world in your name.'
  const w = wording === 'good energy' ? 'good energy will find its way back to ' : 'blessings will find their way back to '
  return `${lead.replace(/\.$/, '')}, so ${w}${occasion === 'funeral' ? 'everyone who loved you.' : 'you all year.'}`
}
