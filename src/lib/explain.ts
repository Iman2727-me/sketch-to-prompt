import type {
  ErrorBody,
  ErrorCode,
  ExplainResult,
  StatusBody,
} from '../../shared/contract'

const STORAGE_KEY = 'sketch-to-prompt.geminiApiKey'

export function getStoredApiKey(): string {
  try {
    return localStorage.getItem(STORAGE_KEY) ?? ''
  } catch {
    return ''
  }
}

export function setStoredApiKey(value: string): void {
  try {
    if (value.trim()) localStorage.setItem(STORAGE_KEY, value.trim())
    else localStorage.removeItem(STORAGE_KEY)
  } catch {
    // Ignore storage failures (private mode, etc.)
  }
}

export class ExplainError extends Error {
  readonly code: ErrorCode | 'offline'

  constructor(code: ErrorCode | 'offline', message: string) {
    super(message)
    this.code = code
  }
}

export async function fetchStatus(): Promise<StatusBody> {
  const response = await fetch('/api/status')
  if (!response.ok) throw new Error('Status is unavailable.')
  return (await response.json()) as StatusBody
}

export async function explainSketch(
  image: string,
  apiKey: string,
  signal: AbortSignal,
): Promise<ExplainResult> {
  let payload: ExplainResult | ErrorBody
  try {
    const response = await fetch('/api/explain', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ image, apiKey: apiKey || undefined }),
      signal,
    })
    payload = (await response.json()) as ExplainResult | ErrorBody
  } catch (error) {
    if (signal.aborted) throw error
    throw new ExplainError('offline', 'Could not reach the app server. Is it still running?')
  }
  if ('error' in payload) throw new ExplainError(payload.code, payload.error)
  return payload
}
