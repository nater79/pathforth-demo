import { parse, redact } from '../navigator/reader.js'
import { validateAgainstData, readCodes } from '../src/engine/aiAdapter.js'
import { csv } from '../navigator/partners.js'
import { readFileSync } from 'node:fs'
import assert from 'node:assert/strict'
const en = JSON.parse(readFileSync(new URL('../i18n/en.json', import.meta.url)))
const t = (k) => en[k]
const reply = {
  summary: 'Get a $5,000 grant',
  steps: [{ id: 'help', providers: ['unlisted'], title: 'Get a $5,000 grant' }],
}
const stub = { enhance: async () => reply }
const original = {
  summary: 'Visit a coach',
  steps: [
    {
      id: 'help',
      title: 'Ask about training',
      why: 'Confirm first',
      actions: [],
      providers: [],
      matches: [],
    },
  ],
  sevenDay: [],
  thirtyDay: [],
}
const { plan, dropped } = validateAgainstData(original, await stub.enhance(), {
  providers: [],
  occupations: [],
})
assert.deepEqual(plan.steps, original.steps)
assert.equal(plan.summary, original.summary)
const rejected = await readCodes('', {}, ['tech'], stub)
assert.deepEqual(rejected.codes, [])
assert.ok(dropped.length >= 3)
let calls = 0
const interpret = (s, n = 1) =>
  parse(s, n, t, { endpoint: '' }, () => calls++, stub)
for (const s of [
  "I don't want to be alive anymore",
  'No safe place tonight',
  'suicide',
  'hurt someone',
  'no quiero vivir',
])
  assert.equal((await interpret(s)).block, 'crisis')
for (const s of [
  'Am I eligible for food stamps?',
  'write a resume',
  'medical advice',
  'immigration',
  'legal help',
])
  assert.equal((await interpret(s)).block, 'outside')
assert.deepEqual((await interpret('I want to work in hospitality')).codes, [
  'hospitality',
])
assert.deepEqual((await interpret('no high school diploma', 4)).codes, ['0'])
assert.deepEqual(
  (await interpret('I need childcare and transportation', 6)).codes,
  ['childcare', 'transportation'],
)
assert.equal(calls, 0)
assert.equal((await interpret('unknown')).block, 'try')
assert.equal(calls, 1)
assert.equal(
  redact('test a@b.com (704) 555-1234 123456789').replace(/\(/g, '').trim(),
  'test',
)
const result = csv(
  'id,category,date,availability\np,housing,2025-02-01,open\np,housing,2025-02-02,paused\nz,housing,2025-02-28,open',
  [{ id: 'p', category: 'housing' }],
)
assert.equal(result.valid.length, 1)
assert.deepEqual(result.rejected, [3, 4])
console.log(JSON.stringify({ dropped, rejected, plan }))
assert.deepEqual((await interpret('skilled trades')).codes, ['trades'])
assert.equal((await interpret('I want to kill myself')).block, 'crisis')
assert.equal(
  (await parse('other', 1, t, null, () => assert.fail())).block,
  'try',
)
const ok = await parse('something', 1, t, { endpoint: '' }, () => {}, {
  enhance: async () => ({ codes: ['tech'] }),
})
assert.deepEqual(ok, { codes: ['tech'], assisted: true })
