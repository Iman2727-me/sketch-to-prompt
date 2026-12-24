import { existsSync, readFileSync } from 'node:fs'
import { parseEnv } from 'node:util'
import type { Provider } from '../shared/contract.ts'

export type ServerConfig = {
  /** `compatible` is any service with an OpenAI-style /chat/completions endpoint. */
  provider: Provider
  apiKey: string
  model: string
  /** Only used by the `compatible` provider. */
  baseUrl: string
  /** Let other devices on the network use the AI access configured on this server. */
  shareKeyOnLan: boolean
  port: number
}

/** Accepts image input and has a free tier, per Google's docs in December 2026. */
export const DEFAULT_MODEL = 'gemini-helium'
export const DEFAULT_PORT = 5173

type Env = Record<string, string | undefined>

export function readConfig(env: Env): ServerConfig {
  const read = (name: string) => env[name]?.trim() ?? ''

  const port = Number(read('PORT') || DEFAULT_PORT)
  if (!Number.isInteger(port) || port < 0 || port > 65535) {
    throw new Error('PORT must be a whole number between 0 and 65535.')
  }
  const common = {
    shareKeyOnLan: read('SHARE_KEY_ON_LAN').toLowerCase() === 'true',
    port,
  }

  const baseUrl = read('AI_BASE_URL').replace(/\/+$/, '')
  if (!baseUrl) {
    return {
      ...common,
      provider: 'gemini',
      apiKey: read('GEMINI_API_KEY'),
      model: read('GEMINI_MODEL') || DEFAULT_MODEL,
      baseUrl: '',
    }
  }
  if (!/^https?:\/\//.test(baseUrl) || !URL.canParse(baseUrl)) {
    throw new Error('AI_BASE_URL must be a full http or https address.')
  }
  if (!read('AI_MODEL')) {
    throw new Error('AI_BASE_URL is set, so AI_MODEL is needed too.')
  }
  return {
    ...common,
    provider: 'compatible',
    apiKey: read('AI_API_KEY'),
    model: read('AI_MODEL'),
    baseUrl,
  }
}

/** Reads `.env` if present. Real environment variables win over the file. */
export function loadConfig(envFile = '.env'): ServerConfig {
  const fromFile = existsSync(envFile)
    ? parseEnv(readFileSync(envFile, 'utf8'))
    : {}
  return readConfig({ ...fromFile, ...process.env })
}
