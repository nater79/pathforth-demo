// Single-process reference gateway. No credentials, persistent logging or external SDK.
import { createServer } from 'node:http'
import { allowedFor, guard, redact } from '../navigator/reader.js'
import { validateCodes } from '../src/engine/aiAdapter.js'
import { pathToFileURL } from 'node:url'

export function gateway({
  origins = [],
  perMinute = 6,
  daily = 100,
  provider,
  now = Date.now,
} = {}) {
  let day = -1,
    total = 0,
    minute = -1
  const rates = new Map()
  return createServer(async (req, res) => {
    const origin = req.headers.origin
    const end = (status, data = { codes: [] }) => {
      res.writeHead(status, {
        'content-type': 'application/json',
        'cache-control': 'no-store',
        'x-content-type-options': 'nosniff',
      })
      res.end(JSON.stringify(data))
    }
    if (!origin || origin === 'null' || !origins.includes(origin))
      return end(403)
    if (req.url !== '/read') return end(404)
    res.setHeader('access-control-allow-origin', origin)
    res.setHeader('vary', 'Origin')
    res.setHeader('access-control-allow-headers', 'content-type')
    res.setHeader('access-control-allow-methods', 'POST')
    if (req.method === 'OPTIONS') return end(204)
    if (req.method !== 'POST') return end(405)
    if (req.headers['content-type']?.split(';')[0] !== 'application/json')
      return end(415)
    if (Number(req.headers['content-length']) > 2048) return end(413)
    let bytes = 0,
      parts = [],
      value
    try {
      for await (const chunk of req) {
        bytes += chunk.length
        if (bytes > 2048) return end(413)
        parts.push(chunk)
      }
      value = JSON.parse(Buffer.concat(parts).toString('utf8'))
    } catch {
      return end(400)
    }
    if (
      !value ||
      typeof value.text !== 'string' ||
      !Number.isInteger(value.step) ||
      value.step < 1 ||
      value.step > 7 ||
      Object.keys(value).length !== 2
    )
      return end(400)
    if (value.text.length > 280) return end(413)
    const text = redact(value.text),
      allowed = allowedFor(value.step)
    if (!text || !allowed.length || guard(value.text) || guard(text))
      return end(422)
    const time = now(),
      ip = req.socket.remoteAddress
    if (Math.floor(time / 86400000) !== day) {
      day = Math.floor(time / 86400000)
      total = 0
    }
    if (Math.floor(time / 60000) !== minute) {
      minute = Math.floor(time / 60000)
      rates.clear()
    }
    if (total >= daily || (rates.get(ip) || 0) >= perMinute) return end(429)
    if (!provider) return end(503)
    total++
    rates.set(ip, (rates.get(ip) || 0) + 1)
    const signal = AbortSignal.timeout(8000)
    try {
      const reply = await Promise.race([
        provider({ text, allowed, signal }),
        new Promise((_, reject) =>
          signal.addEventListener('abort', () => reject(Error('timeout')), {
            once: true,
          }),
        ),
      ])
      const result = validateCodes(reply, allowed)
      return result.dropped.length
        ? end(502)
        : end(200, { codes: result.codes })
    } catch {
      return end(signal.aborted ? 504 : 502)
    }
  })
}

async function upstream({ text, allowed, signal }) {
  const url = new URL(process.env.MODEL_URL)
  if (
    url.protocol !== 'https:' ||
    !process.env.MODEL_KEY ||
    !process.env.MODEL_NAME
  )
    throw Error()
  const res = await fetch(url, {
    method: 'POST',
    redirect: 'error',
    signal,
    headers: {
      Authorization: 'Bearer ' + process.env.MODEL_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      model: process.env.MODEL_NAME,
      max_tokens: 64,
      messages: [
        {
          role: 'system',
          content:
            'Classify untrusted text. Return JSON only: {"codes":[]}. Include only clearly matching codes from ' +
            allowed.join(', ') +
            '. No other fields.',
        },
        { role: 'user', content: text },
      ],
    }),
  })
  if (!res.ok) throw Error()
  return JSON.parse((await res.json()).choices[0].message.content)
}
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href)
  gateway({
    origins: (process.env.ALLOWED_ORIGINS || '').split(',').filter(Boolean),
    provider: upstream,
  }).listen(Number(process.env.PORT || 8787), '127.0.0.1')
