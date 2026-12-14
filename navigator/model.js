import { scoreOccupation, hourlyOf, buildPlan } from '../src/engine/rules.js'
export const groups = [
  {
    interests:
      'healthcare tech trades office logistics hospitality education manufacturing unsure',
  },
  { goal: 'job_now training change better_pay first' },
  {
    skills:
      'caring people computers customer building warehouse driving cooking',
  },
  { education: '0 1 2 4' },
  { schedule: 'weekday_day evenings weekends parttime' },
  { needs: 'no_place housing utility childcare transportation reentry' },
  {
    ageGroup: 'under18 18to24 25plus',
    language: 'en es',
    access: 'accessibility',
  },
]
export const many = ['skills', 'schedule', 'needs', 'access']
export const report = (n) => (n < 10 ? 'suppressed' : n)
export const eligible = (o, a) =>
  !(
    a.ageGroup === 'under18' &&
    ['53-3032', '29-2042', '33-9032'].includes(o.soc)
  )
export function compute(a, occupations, providers) {
  const needs = a.needs || []
  const p = {
    ...a,
    skills: a.skills || [],
    interests: a.interests && a.interests !== 'unsure' ? [a.interests] : [],
    goal: a.goal === 'first' ? 'job_now' : a.goal || 'unsure',
    education: Number(a.education || 0),
    housing: needs.map(
      (n) => ({ housing: 'behind_rent', utility: 'behind_utility' })[n] || n,
    ),
    childcare: needs.includes('childcare') ? 'yes' : 'no',
    transport: needs.includes('transportation') ? 'none' : '',
    language: a.language || 'en',
    schedule: a.schedule || [],
    access: a.access || [],
    payNeed: Number(a.pay || 0),
  }
  const pool = occupations.filter((o) => eligible(o, a))
  const last = pool.find((o) => o.soc === a.last)
  const shared = (o) => o.keySkills.filter((x) => last?.keySkills.includes(x))
  const rows = pool
    .filter((o) => o !== last)
    .map((o) => ({
      o,
      ...scoreOccupation(o, p),
      shared: shared(o),
      gap: o.keySkills.filter((x) => !shared(o).includes(x)),
      pay: hourlyOf(o),
    }))
    .sort(
      (x, y) =>
        y.shared.length - x.shared.length || y.score - x.score || y.pay - x.pay,
    )
  const ready = (r) =>
    r.ready && !(a.goal === 'first' && r.o.workExperience !== 'None')
  const plan = buildPlan(p, { occupations: pool, providers })
  const cats = [
    ...new Set([
      ...[
        'no_place',
        'housing',
        'utility',
        'childcare',
        'transportation',
        'reentry',
      ].filter((k) => needs.includes(k)),
      ...plan.steps.map((s) => s.category),
    ]),
  ]
  if (needs.includes('no_place') && !needs.includes('housing'))
    cats.splice(cats.indexOf('housing'), 1)
  return {
    last,
    readyNow: rows.filter(ready).slice(0, 3),
    withTraining: rows.filter((r) => !ready(r)).slice(0, 3),
    cats,
    steps: plan.steps,
  }
}
