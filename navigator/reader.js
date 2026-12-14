import { groups } from './model.js'
import { readCodes } from '../src/engine/aiAdapter.js'
const patterns = {
  healthcare: /health|hospital\b|nurs|clinic|enferm|salud|medic/,
  trades: /electric|plumb|construct|mecan|oficio/,
  tech: /software|computer|tech|informatic|tecnolog/,
  office: /admin|office|oficina/,
  logistics: /logistic|shipping|warehouse|almacen/,
  hospitality: /hospitality|hosteleria|restaurant|hotel|cocina/,
  education: /teach|school|educa/,
  manufacturing: /factory|manufactur|fabrica/,
  unsure: /unsure|not sure|no se|no lo se|no idea|undecided/,
  job_now: /asap|urgent|right away|soon|\bnow\b|immediat|ahora|ya mismo|pronto/,
  change: /change|switch|cambio|cambiar/,
  training: /train|study|curso|capacit|estudi/,
  better_pay: /earn more|better pay|ganar mas|mas dinero/,
  first:
    /first job|no (work )?(history|experience)|primer empleo|sin experiencia/,
  caring: /care|cuid/,
  people: /people|gente/,
  computers: /computer|computador|excel|software/,
  building: /build|constru/,
  customer: /service|customer|client/,
  warehouse: /warehouse|almacen/,
  driving: /driver|driving|conduc/,
  cooking: /cook|cocin/,
  0: /no diploma|no high school|sin diploma|no termine/,
  1: /high school|\bged\b|secundaria/,
  2: /certificate|college|certific/,
  4: /bachelor|degree|licenciatura/,
  weekday_day: /weekday|entre semana/,
  weekends: /weekend|fin de semana/,
  evenings: /night|evening|tarde/,
  parttime: /part.time|tiempo parcial/,
  childcare: /child ?care|daycare|cuidado infantil|guarderia/,
  transportation: /\bbus\b|ride|transport|car trouble/,
  housing: /rent|housing|evict|vivienda|alquiler/,
  utility: /utilit|bill|power|luz|agua/,
  reentry: /reentry|reinsercion/,
  en: /english|ingles/,
  es: /spanish|espanol/,
  under18: /under 18|menor de 18|minor/,
  accessibility: /wheelchair|accessib|accesib|discapacidad/,
}
export const allowedFor = (n) =>
  Object.values(groups[n - 1] || {})
    .join(' ')
    .split(' ')
    .filter((x) => x && !/\d/.test(x))
export function redact(value) {
  return value
    .replace(/\S+@\S+/g, ' ')
    .replace(/\+?\d[\d .()\-]{5,}\d/g, ' ')
    .replace(/\d{5,}/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}
export function guard(value) {
  const x = value
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[’']/g, '')
  if (
    /suicid|self[ -]?harm|\bkill|hurt (myself|someone|them|him|her|others)|end my life|want to die|dont want to (be alive|live)|violence|violent|in danger|unsafe|not safe|abuse|no (safe )?(place|shelter|where)|no tengo donde|unsafe|danger tonight|abusive|harm (others|someone|myself)|shoot (myself|someone)|take my life|end it all|no quiero estar viv|nowhere to|sleep outside|homeless tonight|sin (refugio|techo)|donde dormir|no quiero vivir|matar|hacerme dano|peligro|violen|agresion/.test(
      x,
    )
  )
    return 'crisis'
  if (
    /legal|lawyer|court|medical advice|medical help|prescribe|medication|health advice|medical question|asylum|derecho|salud medica|doctor advice|diagnos|medicin|treatment|prescription|symptom|immigra|visa\b|eligible|eligibility|qualify|food stamps|benefits|medicaid|\bsnap\b|resume|\bcv\b|abogad|diagnost|tratamiento|medicament|inmigra|beneficio|elegible|curriculum|consejo medico/.test(
      x,
    )
  )
    return 'outside'
  return ''
}
export async function parse(raw, n, t, config, count, adapter) {
  const block = guard(raw)
  if (block) return { block }
  const value = redact(raw).toLowerCase()
  if (!value) return { block: 'try' }
  const x = value.normalize('NFD').replace(/[\u0300-\u036f]/g, '')
  const codes = []
  for (const set of Object.values(groups[n - 1])) {
    const values = set.split(' ')
    const exact = values.find((v) => value === t(v).toLowerCase())
    const found = exact ? [exact] : values.filter((v) => patterns[v]?.test(x))
    codes.push(...([3, 5, 6].includes(n) ? found : found.slice(0, 1)))
  }
  if (n === 4 && codes.length) codes.splice(1)
  if (codes.length) return { codes }
  const allowed = allowedFor(n)
  if (!config || !allowed.length) return { block: 'try' }
  count()
  const result = await readCodes(
    config.endpoint,
    { text: value, step: n },
    allowed,
    adapter,
  )
  return result.codes.length
    ? { codes: result.codes, assisted: true }
    : { block: 'try' }
}
