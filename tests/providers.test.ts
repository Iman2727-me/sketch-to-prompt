import type { IncomingHttpHeaders } from 'node:http'
import { describe, expect, it } from 'vitest'
import { toPublicError, type Analyse } from '../server/analyse.ts'
import { createCompatibleAnalyser } from '../server/compatible.ts'
import { createGeminiAnalyser } from '../server/gemini.ts'
import { listen, PNG, PNG_BASE64, readText } from './helpers.ts'

const INPUT = {
  apiKey: 'test-key',
  model: 'test-model',
  mimeType: 'image/png' as const,
  data: PNG_BASE64,
}

/** A stand-in AI service that records the request and gives a fixed answer. */
async function fakeService(status: number, body: unknown, delayMs = 0) {
  const seen: { url?: string; headers?: IncomingHttpHeaders; body?: any } = {}
  const url = await listen(async (req, res) => {
    seen.url = req.url
    seen.headers = req.headers
    seen.body = JSON.parse(await readText(req))
    setTimeout(() => {
      res.writeHead(status, { 'Content-Type': 'application/json' })
      res.end(JSON.stringify(body))
    }, delayMs)
  })
  return { url, seen }
}

const failure = (analyse: Analyse, provider: 'gemini' | 'compatible') =>
  analyse(INPUT).then(
    () => null,
    (error: unknown) => toPublicError(error, provider),
  )

describe('Gemini, through the real SDK', () => {
  it('sends the sketch and turns storage off', async () => {
    const { url, seen } = await fakeService(200, {
      id: 'x',
      status: 'completed',
      steps: [{ type: 'model_output', content: [{ type: 'text', text: 'hello' }] }],
    })
    expect(await createGeminiAnalyser({ baseUrl: url })(INPUT)).toBe('hello')
    expect(seen.headers?.['x-goog-api-key']).toBe('test-key')
    expect(seen.url).not.toContain('test-key')
    expect(seen.body).toMatchObject({ model: 'test-model', store: false })
    expect(seen.body.input[1]).toMatchObject({ type: 'image', data: PNG_BASE64 })
  })

  it.each([
    [400, 'API key not valid', 'invalid_key'],
    [403, 'denied', 'invalid_key'],
    [404, 'no such model', 'model_unavailable'],
    [429, 'quota', 'rate_limited'],
    [500, 'boom', 'upstream_error'],
  ])('maps a %i reply (%s) to %s', async (status, message, code) => {
    const { url } = await fakeService(status, { error: { message } })
    expect(await failure(createGeminiAnalyser({ baseUrl: url }), 'gemini')).toMatchObject({ code })
  })

  it('gives up after the timeout', async () => {
    const { url } = await fakeService(200, {}, 2000)
    const error = await failure(createGeminiAnalyser({ baseUrl: url, timeoutMs: 100 }), 'gemini')
    expect(error).toMatchObject({ code: 'timeout' })
  })
})

describe('OpenAI-compatible services', () => {
  const reply = { choices: [{ message: { content: 'hello' } }] }

  it('sends the sketch as a chat message', async () => {
    const { url, seen } = await fakeService(200, reply)
    expect(await createCompatibleAnalyser({ baseUrl: `${url}/v1` })(INPUT)).toBe('hello')
    expect(seen.url).toBe('/v1/chat/completions')
    expect(seen.headers?.authorization).toBe('Bearer test-key')
    expect(seen.body.messages[0].content[1].image_url.url).toBe(PNG)
  })

  it('sends no Authorization header without a key', async () => {
    const { url, seen } = await fakeService(200, reply)
    await createCompatibleAnalyser({ baseUrl: url })({ ...INPUT, apiKey: '' })
    expect(seen.headers?.authorization).toBeUndefined()
  })

  it('maps errors and timeouts', async () => {
    const denied = await fakeService(401, {})
    expect(await failure(createCompatibleAnalyser({ baseUrl: denied.url }), 'compatible')).toMatchObject({
      code: 'invalid_key',
    })
    const slow = await fakeService(200, reply, 2000)
    expect(
      await failure(createCompatibleAnalyser({ baseUrl: slow.url, timeoutMs: 100 }), 'compatible'),
    ).toMatchObject({ code: 'timeout' })
  })
})
