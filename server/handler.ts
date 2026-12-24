import type { IncomingMessage, ServerResponse } from 'node:http'
import { isIP } from 'node:net'
import {
  MISSING_KEY_MESSAGE,
  type ErrorBody,
  type ExplainResult,
  type StatusBody,
} from '../shared/contract.ts'
import { toPublicError, type Analyse } from './analyse.ts'
import type { ServerConfig } from './config.ts'
import { PublicError } from './errors.ts'
import { parseExplainResponse } from './parse.ts'
import { validateExplainRequest } from './validate.ts'

export const MAX_BODY_BYTES = 6 * 1024 * 1024

type HandlerOptions = {
  config: Pick<ServerConfig, 'provider' | 'apiKey' | 'model' | 'shareKeyOnLan'>
  analyse: Analyse
  maxBodyBytes?: number
  log?: (line: string) => void
}

/** Handles `/api/*` and resolves true, or resolves false for any other path. */
export type ApiHandler = (
  req: IncomingMessage,
  res: ServerResponse,
) => Promise<boolean>

function sendJson(
  res: ServerResponse,
  status: number,
  body: ExplainResult | StatusBody | ErrorBody,
) {
  res.writeHead(status, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
    'X-Content-Type-Options': 'nosniff',
  })
  res.end(JSON.stringify(body))
}

/**
 * Accepts `localhost` and plain IP addresses. Refusing other names stops a
 * website from pointing its own domain at this machine (DNS rebinding).
 */
function isTrustedHost(host: string | undefined): boolean {
  if (!host || !URL.canParse(`http://${host}`)) return false
  const { hostname } = new URL(`http://${host}`)
  return hostname === 'localhost' || isIP(hostname.replace(/^\[|\]$/g, '')) !== 0
}

function assertSameSite(req: IncomingMessage) {
  const { host, origin } = req.headers
  const sameOrigin =
    origin === undefined ||
    (URL.canParse(origin) && new URL(origin).host === host)
  if (!isTrustedHost(host) || !sameOrigin) {
    throw new PublicError(403, 'forbidden', 'This request came from an address the server does not accept.')
  }
}

/** True only for a direct connection from this machine, not via a proxy. */
function isLocal(req: IncomingMessage): boolean {
  if (req.headers['x-forwarded-for'] || req.headers.forwarded) return false
  const address = req.socket.remoteAddress ?? ''
  return address === '::1' || /^(::ffff:)?127\./.test(address)
}

function readBody(req: IncomingMessage, limit: number): Promise<string> {
  return new Promise((resolve, reject) => {
    const tooLarge = () => {
      req.removeAllListeners('data')
      req.resume() // Discard the rest so the browser can still read the reply.
      reject(new PublicError(413, 'too_large', 'The sketch image is too large.'))
    }
    if (Number(req.headers['content-length']) > limit) {
      tooLarge()
      return
    }
    const chunks: Buffer[] = []
    let size = 0
    req.on('data', (chunk: Buffer) => {
      size += chunk.length
      if (size > limit) tooLarge()
      else chunks.push(chunk)
    })
    req.on('end', () => resolve(Buffer.concat(chunks).toString('utf8')))
    req.on('error', reject)
  })
}

async function readJson(req: IncomingMessage, limit: number): Promise<unknown> {
  // Browsers cannot send this content type cross-site without a preflight.
  const type = req.headers['content-type']?.split(';')[0].trim().toLowerCase()
  if (type !== 'application/json') {
    throw new PublicError(415, 'bad_request', 'Send the sketch as application/json.')
  }
  const raw = await readBody(req, limit)
  try {
    return JSON.parse(raw)
  } catch {
    throw new PublicError(400, 'bad_request', 'The request body is not valid JSON.')
  }
}

export function createApiHandler({
  config,
  analyse,
  maxBodyBytes = MAX_BODY_BYTES,
  log = console.error,
}: HandlerOptions): ApiHandler {
  const { provider, model } = config

  /** A compatible service may need no key, so being allowed to use it is enough. */
  const serverReadyFor = (req: IncomingMessage) =>
    (isLocal(req) || config.shareKeyOnLan) &&
    (provider === 'compatible' || config.apiKey !== '')

  const explain = async (req: IncomingMessage): Promise<ExplainResult> => {
    const input = validateExplainRequest(await readJson(req, maxBodyBytes))
    // Keys typed into the app are Gemini keys. Never pass one to another service.
    const visitorKey = provider === 'gemini' ? input.apiKey : ''
    if (!visitorKey && !serverReadyFor(req)) {
      throw new PublicError(401, 'missing_key', MISSING_KEY_MESSAGE[provider])
    }

    let reply: string
    try {
      reply = await analyse({
        apiKey: visitorKey || config.apiKey,
        model,
        mimeType: input.mimeType,
        data: input.data,
      })
    } catch (error) {
      const failure = toPublicError(error, provider)
      const status = (error as { status?: unknown } | null)?.status
      log(`AI call failed: ${failure.code} (upstream status ${Number(status) || 'none'})`)
      throw failure
    }
    return parseExplainResponse(reply)
  }

  return async (req, res) => {
    const path = (req.url ?? '').split('?')[0]
    if (path !== '/api' && !path.startsWith('/api/')) return false

    try {
      assertSameSite(req)
      const allowed = { '/api/status': 'GET', '/api/explain': 'POST' }[path]
      if (!allowed) throw new PublicError(404, 'not_found', 'Unknown API path.')
      if (req.method !== allowed) {
        res.setHeader('Allow', allowed)
        throw new PublicError(405, 'method_not_allowed', `Use ${allowed} for this path.`)
      }
      if (path === '/api/status') {
        sendJson(res, 200, {
          ready: serverReadyFor(req),
          provider,
          model,
        })
      } else {
        sendJson(res, 200, await explain(req))
      }
    } catch (error) {
      if (error instanceof PublicError) {
        sendJson(res, error.status, { error: error.message, code: error.code })
      } else {
        log(`Unexpected API error: ${error instanceof Error ? error.name : 'unknown'}`)
        sendJson(res, 500, { error: 'Something went wrong on the server.', code: 'internal' })
      }
    }
    return true
  }
}
