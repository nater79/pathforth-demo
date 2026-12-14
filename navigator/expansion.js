import { t } from '../src/i18n.js'
import { csv, validate } from './partners.js'
export const scenarios = [
  {
    goal: 'first',
    interests: 'unsure',
    ageGroup: '18to24',
    education: '1',
    skills: ['people'],
    schedule: ['weekends'],
  },
  {
    goal: 'change',
    interests: 'office',
    education: '1',
    last: '41-2011',
    pay: 22,
    skills: ['customer', 'people'],
  },
  {
    goal: 'job_now',
    interests: 'healthcare',
    education: '0',
    needs: ['no_place', 'housing', 'utility', 'transportation'],
  },
]
const rows = [
  ['intake', 'built'],
  ['intake', 'built'],
  ['about', 'built'],
  ['plan', 'built'],
  ['plan', 'built'],
  ['employers', 'demo'],
  ['partners', 'demo'],
  ['consent', 'demo'],
  ['intake', 'built'],
  ['about', 'proposed'],
]
export function evaluator() {
  return (
    '<div class="phasegrid">' +
    scenarios
      .map(
        (_, i) =>
          '<button data-scenario="' +
          (i + 1) +
          '">' +
          t('scenario' + (i + 1)) +
          '</button>',
      )
      .join('') +
    '</div><table><caption>' +
    t('caption') +
    '</caption><thead><tr>' +
    ['feature', 'state', 'screen']
      .map((k) => '<th scope="col">' + t(k) + '</th>')
      .join('') +
    '</tr></thead><tbody>' +
    rows
      .map(
        ([route, status], i) =>
          '<tr><th scope="row">R' +
          (i + 1) +
          ' · ' +
          t('r' + (i + 1)) +
          '</th><td>' +
          t(status) +
          '</td><td><a href="#/' +
          (route === 'intake' ? 'intake/1' : route) +
          '">' +
          t(route) +
          '</a></td></tr>',
      )
      .join('') +
    '</tbody></table>'
  )
}
export function expand({
  page,
  s,
  providers,
  occupations,
  cat,
  record,
  directory,
  options,
  wage,
  save,
}) {
  const $ = (id) => document.getElementById(id)
  const title = '<p>' + t('phase') + ' · ' + t('demo') + '</p>'
  if (page === 'employers') {
    const o = occupations.find((x) => x.soc === s.role) || occupations[0]
    return (
      title +
      '<label class="field">' +
      t('route') +
      '<select id="role">' +
      options(
        occupations.map((x) => x.soc),
        o.soc,
      ) +
      '</select></label><label class="field">' +
      t('offer') +
      '<input type="number" step=".01" min="0" max="999" id="offer"></label><p role="status" id="band"></p>' +
      wage(o) +
      '<p>' +
      o.keySkills.map((x) => t(x)).join(', ') +
      '</p><p>' +
      t('employerText') +
      '</p>' +
      record(directory[6]) +
      record(directory[7])
    )
  }
  const cats = [...new Set(providers.map((p) => p.category))]
  const select = (v) =>
    cats
      .map(
        (k) =>
          '<option value="' +
          k +
          '" ' +
          (v === k ? 'selected' : '') +
          '>' +
          cat(k) +
          '</option>',
      )
      .join('')
  const day = new Date().toISOString().slice(0, 10)
  const sample = (p, i) => t('samplePartner') + ' ' + (i + 1) + ' · ' + p.id
  s.edits ??= {}
  s.staged ??= {}
  const stale = (p) =>
    !s.edits[p.id] ||
    Date.parse(day) - Date.parse(s.edits[p.id].date) > 90 * 86400000
  const pending = (p) => s.staged[p.id] || stale(p)
  const list = () => {
    const query = $('search').value.toLowerCase(),
      filter = $('filter').value
    $('pendingCount').textContent =
      t('pending') + ' · ' + providers.filter(pending).length
    $('partnersList').innerHTML =
      providers
        .map((p, i) => {
          const item = s.staged[p.id] || s.edits[p.id] || p
          const name = sample(p, i) + ' · ' + cat(item.category)
          if (
            !name.toLowerCase().includes(query) ||
            (filter && filter !== item.category) ||
            ($('only').checked && !pending(p))
          )
            return ''
          return (
            '<details><summary>' +
            name +
            (pending(p) ? ' · ' + t('pending') : ' · ' + t(item.availability)) +
            '</summary><form data-partner="' +
            p.id +
            '"><label class="field">' +
            t('filter') +
            '<select name="category">' +
            select(item.category) +
            '</select></label><label class="field">' +
            t('date') +
            '<input type="date" max="' +
            day +
            '" name="date" required value="' +
            (item.date || '') +
            '"></label><label class="field">' +
            t('availability') +
            '<select name="availability">' +
            options(['open', 'paused'], item.availability) +
            '</select></label><button>' +
            t('save') +
            '</button></form>' +
            (s.staged[p.id]
              ? '<p>' +
                cat(item.category) +
                ' · ' +
                item.date +
                ' · ' +
                t(item.availability) +
                '</p><button data-approve="' +
                p.id +
                '">' +
                t('approve') +
                '</button>'
              : '') +
            '<button data-op="refer" data-id="' +
            p.id +
            '">' +
            t(s.refer.includes(p.id) ? 'remove' : 'refer') +
            '</button></details>'
          )
        })
        .join('') || t('none')
  }
  const inform = (msg) => {
    save()
    list()
    $('feedback').textContent = msg
    $('feedback').focus()
  }
  queueMicrotask(() => {
    $('search').oninput = list
    $('filter').onchange = list
    $('only').onchange = list
    $('partnersList').onsubmit = (e) => {
      e.preventDefault()
      const row = {
        id: e.target.dataset.partner,
        ...Object.fromEntries(new FormData(e.target)),
      }
      if (!validate(row, providers)) return inform(t('invalid'))
      s.staged[row.id] = row
      inform(t('pending'))
    }
    $('partnersList').onclick = (e) => {
      const id = e.target.dataset.approve
      if (!id || !s.staged[id]) return
      s.edits[id] = s.staged[id]
      delete s.staged[id]
      inform(t('approve') + ' · ' + id)
    }
    $('upload').onchange = async (e) => {
      const file = e.target.files[0]
      if (!file || file.size > 32768) return inform(t('invalid'))
      const { valid, rejected } = csv(await file.text(), providers)
      if (!e.target.isConnected) return
      valid.forEach((r) => (s.staged[r.id] = r))
      inform(
        t('accepted') +
          ' · ' +
          valid.length +
          ' / ' +
          t('rejected') +
          ' · ' +
          (rejected.join(', ') || '0'),
      )
    }
    list()
  })
  return (
    title +
    '<p>' +
    t('steward') +
    '</p><label class="field">' +
    t('search') +
    '<input id="search" autocomplete="off"></label><label class="field">' +
    t('filter') +
    '<select id="filter"><option value="">' +
    t('all') +
    '</option>' +
    select('') +
    '</select></label><label class="complete"><input type="checkbox" id="only"><span id="pendingCount"></span></label><details><summary>' +
    t('import') +
    '</summary><p>' +
    t('format') +
    '</p><code>id,category,date,availability<br>pr-coach-1,coaching,' +
    day +
    ',open</code><label class="field">' +
    t('import') +
    '<input id="upload" type="file" accept=".csv"></label></details><p role="status" tabindex="-1" id="feedback"></p><div id="partnersList"></div>'
  )
}
