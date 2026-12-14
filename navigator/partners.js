export const validDate = (x) =>
  /^\d{4}-\d\d-\d\d$/.test(x) &&
  Number.isFinite(Date.parse(x)) &&
  new Date(x).toISOString().slice(0, 10) === x &&
  x <= new Date().toISOString().slice(0, 10)
export function validate(item, providers) {
  return (
    providers.some((p) => p.id === item.id) &&
    providers.some((p) => p.category === item.category) &&
    validDate(item.date) &&
    ['open', 'paused'].includes(item.availability)
  )
}
export function csv(raw, providers) {
  const lines = raw
    .replace(/^\uFEFF/, '')
    .trim()
    .split(/\r?\n/)
  const valid = [],
    rejected = [],
    ids = new Set()
  if (lines.shift() !== 'id,category,date,availability')
    return { valid, rejected: [1] }
  lines.forEach((line, i) => {
    const [id, category, date, availability, ...rest] = line
      .split(',')
      .map((x) => x.trim())
    const row = { id, category, date, availability }
    if (rest.length || !validate(row, providers) || ids.has(id))
      rejected.push(i + 2)
    else {
      valid.push(row)
      ids.add(id)
    }
  })
  return { valid, rejected }
}
