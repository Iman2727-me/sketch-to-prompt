import { EXPLAIN_PROMPT, type Analyse } from './analyse.ts'

type ChatReply = { choices?: { message?: { content?: unknown } }[] }

/** Talks to any service that offers an OpenAI-style /chat/completions endpoint. */
export function createCompatibleAnalyser({
  baseUrl,
  timeoutMs = 180_000, // Models running on a laptop can be slow.
}: {
  baseUrl: string
  timeoutMs?: number
}): Analyse {
  return async ({ apiKey, model, mimeType, data }) => {
    const response = await fetch(`${baseUrl}/chat/completions`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        ...(apiKey && { Authorization: `Bearer ${apiKey}` }),
      },
      body: JSON.stringify({
        model,
        messages: [
          {
            role: 'user',
            content: [
              { type: 'text', text: EXPLAIN_PROMPT },
              { type: 'image_url', image_url: { url: `data:${mimeType};base64,${data}` } },
            ],
          },
        ],
      }),
      signal: AbortSignal.timeout(timeoutMs),
    })
    if (!response.ok) {
      const message = (await response.text()).slice(0, 2000)
      throw Object.assign(new Error(message), { status: response.status })
    }
    const reply = (await response.json()) as ChatReply
    const content = reply.choices?.[0]?.message?.content
    return typeof content === 'string' ? content : ''
  }
}
