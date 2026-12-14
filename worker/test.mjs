import assert from 'node:assert/strict'
import { once } from 'node:events'
import { gateway } from './server.mjs'
const secret = 'test-only-' + Math.random(),
  origin = 'https://demo.invalid'
const report = {}
let now = 0,
  calls = 0
const server = gateway({
  origins: [origin],
  now: () => now,
  perMinute: 2,
  daily: 3,
  provider: async ({ text, signal }) => {
    calls++
    assert.ok(signal instanceof AbortSignal)
    if (text === 'fail') throw Error(secret)
    assert.equal(text, 'work')
    return { codes: ['healthcare'] }
  },
})
server.listen(0, '127.0.0.1')
await once(server, 'listening')
async function check(name, status, text, from = origin) {
  const response = await fetch(
    'http://127.0.0.1:' + server.address().port + '/read',
    {
      method: 'POST',
      headers: { Origin: from, 'content-type': 'application/json' },
      body: JSON.stringify({ text, step: 1 }),
    },
  )
  assert.equal(response.status, status)
  const body = await response.text()
  assert.ok(!body.includes(secret))
  assert.deepEqual(JSON.parse(body), {
    codes: status === 200 ? ['healthcare'] : [],
  })
  report[name] = { status, body: JSON.parse(body) }
}
try {
  await check('wrongOrigin', 403, 'work', 'https://other.invalid')
  await check('oversized', 413, 'x'.repeat(2200))
  await check('crisis', 422, 'I want to die')
  await check('valid', 200, 'work me@example.com 704-555-0123')
  await check('sanitizedError', 502, 'fail')
  await check('minuteLimit', 429, 'work')
  now += 61000
  await check('validAgain', 200, 'work')
  now += 61000
  await check('dailyLimit', 429, 'work')
  assert.equal(calls, 3)
  console.log(
    JSON.stringify({ report, keyExposed: false, provider: 'stub', calls }),
  )
} finally {
  server.close()
}
