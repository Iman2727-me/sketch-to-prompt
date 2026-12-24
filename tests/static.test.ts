import { resolve } from 'node:path'
import { describe, expect, it } from 'vitest'
import { resolveStaticPath, serveStatic } from '../server/static.ts'
import { listen } from './helpers.ts'

const root = resolve('public')

describe('static files', () => {
  it('serves files with a content security policy', async () => {
    const url = await listen((req, res) => void serveStatic(root, req, res))
    const response = await fetch(`${url}/favicon.svg`)
    expect(response.status).toBe(200)
    expect(response.headers.get('content-type')).toBe('image/svg+xml')
    expect(response.headers.get('content-security-policy')).toContain("default-src 'self'")
    expect((await fetch(`${url}/missing.js`)).status).toBe(404)
  })

  it.each(['/../package.json', '/%2e%2e/package.json', '/..%5cpackage.json', '/%00', '/%'])(
    'does not leave the folder for %s',
    (path) => {
      const file = resolveStaticPath(root, path)
      expect(file === null || file.startsWith(root)).toBe(true)
    },
  )
})
