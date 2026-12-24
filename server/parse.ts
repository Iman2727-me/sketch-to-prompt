import type { ExplainResult } from '../shared/contract.ts'
import { PublicError } from './errors.ts'

const text = (value: unknown) => (typeof value === 'string' ? value.trim() : '')

/**
 * Turns the model's reply into an intent and its reasoning. The request asks for
 * JSON, but a different model may still wrap it in a code fence or answer in
 * prose, so both are accepted. Broken JSON is an error, never shown as a result.
 */
export function parseExplainResponse(raw: string): ExplainResult {
  const trimmed = raw.trim()
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/.exec(trimmed)
  const candidate = fenced?.[1] ?? trimmed

  if (/^[{[]/.test(candidate)) {
    let parsed: unknown
    try {
      parsed = JSON.parse(candidate)
    } catch {
      parsed = null
    }
    const { intent, reasoning } = (parsed ?? {}) as Record<string, unknown>
    const result = { intent: text(intent), reasoning: text(reasoning) }
    if (result.intent || result.reasoning) {
      return {
        intent: result.intent || result.reasoning,
        reasoning: result.reasoning || result.intent,
      }
    }
  } else if (candidate) {
    return { intent: candidate, reasoning: candidate }
  }

  throw new PublicError(
    502,
    'bad_response',
    'The AI replied, but not in a form this app can read. Try again.',
  )
}
