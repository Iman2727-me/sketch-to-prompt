import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import type { IncomingMessage, ServerResponse } from 'node:http'
import { extname, join, resolve, sep } from 'node:path'
import { pipeline } from 'node:stream/promises'

const TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.woff2': 'font/woff2',
}

/** Maps a request path to a file inside `root`, or null if it points outside. */
export function resolveStaticPath(root: string, url: string): string | null {
  let path: string
  try {
    path = decodeURIComponent(url.split('?')[0])
  } catch {
    return null
  }
  if (path.includes('\0')) return null
  const base = resolve(root)
  const file = resolve(join(base, path.endsWith('/') ? `${path}index.html` : path))
  return file.startsWith(base + sep) ? file : null
}

/** Serves the built client from `root`. */
export async function serveStatic(
  root: string,
  req: IncomingMessage,
  res: ServerResponse,
): Promise<void> {
  const fail = (status: number, message: string) => {
    res.writeHead(status, { 'Content-Type': 'text/plain; charset=utf-8' })
    res.end(message)
  }
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    fail(405, 'Method not allowed')
    return
  }
  const file = resolveStaticPath(root, req.url ?? '/')
  const info = file ? await stat(file).catch(() => null) : null
  if (!file || !info?.isFile()) {
    fail(404, 'Not found')
    return
  }

  res.writeHead(200, {
    'Content-Type': TYPES[extname(file)] ?? 'application/octet-stream',
    'Content-Length': info.size,
    // Vite puts a content hash in every file name under assets/.
    'Cache-Control': file.startsWith(resolve(root, 'assets') + sep)
      ? 'public, max-age=31536000, immutable'
      : 'no-cache',
    'Content-Security-Policy':
      "default-src 'self'; img-src 'self' data:; font-src 'self' data:; object-src 'none'; base-uri 'none'; form-action 'none'; frame-ancestors 'none'",
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'no-referrer',
  })
  if (req.method === 'HEAD') {
    res.end()
    return
  }
  // A visitor closing the page mid-download is not an error worth reporting.
  await pipeline(createReadStream(file), res).catch(() => {})
}
