import { request } from 'node:http'
import { describe, expect, it, vi } from 'vitest'
import type { Analyse } from '../server/analyse.ts'
import { createApiHandler } from '../server/handler.ts'
import { listen, PNG } from './helpers.ts'

const REPLY = { intent: 'A flow', reasoning: 'Two boxes' }

async function start(
  config: Partial<Parameters<typeof createApiHandler>[0]['config']> = {},
  analyse: Analyse = async () => JSON.stringify(REPLY),
) {
  const spy = vi.fn(analyse)
  const log = vi.fn()
  const handle = createApiHandler({
    config: { provider: 'gemini', apiKey: '', model: 'test-model', shareKeyOnLan: false, ...config },
    analyse: spy,
    maxBodyBytes: 2000,
    log,
  })
  const url = await listen((req, res) => {
    void handle(req, res).then((handled) => {
      if (!handled) res.writeHead(418).end()
    })
  })
  const explain = (body: unknown, headers: Record<string, string> = {}) =>
    fetch(`${url}/api/explain`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', ...headers },
      body: typeof body === 'string' ? body : JSON.stringify(body),
    })
  return { url, explain, analyse: spy, log }
}

/** fetch() does not allow setting Host, so this uses the lower-level client. */
const statusWithHost = (url: string, host: string) =>
  new Promise<number | undefined>((resolve, reject) => {
    request(`${url}/api/status`, { headers: { host } }, (res) => {
      res.resume()
      resolve(res.statusCode)
    })
      .on('error', reject)
      .end()
  })

describe('API handler', () => {
  it('leaves other paths alone', async () => {
    const { url } = await start()
    expect((await fetch(`${url}/apiary`)).status).toBe(418)
  })

  it('never calls the AI without a key', async () => {
    const { explain, analyse } = await start()
    const response = await explain({ image: PNG })
    expect(response.status).toBe(401)
    expect(await response.json()).toMatchObject({ code: 'missing_key' })
    expect(analyse).not.toHaveBeenCalled()
  })

  it('uses the server key locally, and prefers the key typed in the app', async () => {
    const { url, explain, analyse } = await start({ apiKey: 'server-key' })
    expect(await (await fetch(`${url}/api/status`)).json()).toEqual({
      ready: true,
      provider: 'gemini',
      model: 'test-model',
    })
    expect(await (await explain({ image: PNG })).json()).toEqual(REPLY)
    await explain({ image: PNG, apiKey: 'visitor-key' })
    expect(analyse.mock.calls.map(([input]) => input.apiKey)).toEqual(['server-key', 'visitor-key'])
  })

  it('does not lend the server key to forwarded requests unless told to', async () => {
    const forwarded = { 'X-Forwarded-For': '203.0.113.9' }
    const closed = await start({ apiKey: 'server-key' })
    expect((await closed.explain({ image: PNG }, forwarded)).status).toBe(401)
    expect(closed.analyse).not.toHaveBeenCalled()

    const shared = await start({ apiKey: 'server-key', shareKeyOnLan: true })
    expect((await shared.explain({ image: PNG }, forwarded)).status).toBe(200)
  })

  it('works without a key on a compatible service, and never sends it a Gemini key', async () => {
    const { explain, analyse } = await start({ provider: 'compatible' })
    expect((await explain({ image: PNG, apiKey: 'visitor-key' })).status).toBe(200)
    expect(analyse.mock.calls[0][0].apiKey).toBe('')
  })

  it('refuses other websites and unknown host names', async () => {
    const { url, explain, analyse } = await start({ apiKey: 'server-key' })
    const response = await explain({ image: PNG }, { Origin: 'https://evil.example' })
    expect(response.status).toBe(403)
    expect(await statusWithHost(url, 'evil.example')).toBe(403)
    expect(await statusWithHost(url, 'localhost:5173')).toBe(200)
    expect(analyse).not.toHaveBeenCalled()
  })

  it('rejects malformed requests', async () => {
    const { url, explain } = await start({ apiKey: 'server-key' })
    expect((await explain('{')).status).toBe(400)
    expect((await explain({ image: PNG }, { 'Content-Type': 'text/plain' })).status).toBe(415)
    expect((await explain({ image: 'x'.repeat(3000) })).status).toBe(413)
    expect((await fetch(`${url}/api/explain`)).status).toBe(405)
    expect((await fetch(`${url}/api/nope`)).status).toBe(404)
  })

  it('never repeats upstream error text to the browser or the log', async () => {
    const { explain, log } = await start({ apiKey: 'server-key' }, async () => {
      throw Object.assign(new Error('secret upstream detail'), { status: 429 })
    })
    const response = await explain({ image: PNG })
    expect(response.status).toBe(429)
    expect(await response.text()).not.toContain('secret')
    expect(log.mock.calls.flat().join()).not.toContain('secret')
  })
})
