import { GoogleGenAI } from '@google/genai'
import { EXPLAIN_PROMPT, type Analyse } from './analyse.ts'

const RESPONSE_SCHEMA = {
  type: 'object',
  properties: {
    intent: { type: 'string' },
    reasoning: { type: 'string' },
  },
  required: ['intent', 'reasoning'],
}

/** `baseUrl` and `timeoutMs` exist so tests can point the real SDK at a fake API. */
export function createGeminiAnalyser(
  { baseUrl, timeoutMs = 60_000 }: { baseUrl?: string; timeoutMs?: number } = {},
): Analyse {
  return async ({ apiKey, model, mimeType, data }) => {
    const client = new GoogleGenAI({
      apiKey,
      enterprise: false,
      httpOptions: { baseUrl },
    })
    const interaction = await client.interactions.create(
      {
        model,
        // Interactions are kept by Google unless this is switched off.
        store: false,
        input: [
          { type: 'text', text: EXPLAIN_PROMPT },
          { type: 'image', data, mime_type: mimeType },
        ],
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: RESPONSE_SCHEMA,
        },
      },
      { timeout: timeoutMs, maxRetries: 0 },
    )
    return interaction.output_text ?? ''
  }
}
