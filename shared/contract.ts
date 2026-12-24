/** Types and limits shared by the browser code and the server. */

export type ExplainResult = {
  /** One paragraph: what the sketch is trying to communicate. */
  intent: string
  /** Elements, labels, connections and ambiguities behind that conclusion. */
  reasoning: string
}

export type ErrorCode =
  | 'bad_request'
  | 'forbidden'
  | 'not_found'
  | 'method_not_allowed'
  | 'too_large'
  | 'missing_key'
  | 'invalid_key'
  | 'rate_limited'
  | 'model_unavailable'
  | 'timeout'
  | 'bad_response'
  | 'upstream_error'
  | 'internal'

export type ErrorBody = { error: string; code: ErrorCode }

export type Provider = 'gemini' | 'compatible'

export type StatusBody = {
  /** True when this visitor may use the AI access configured on the server. */
  ready: boolean
  provider: Provider
  model: string
}

export const MISSING_KEY_MESSAGE: Record<Provider, string> = {
  gemini:
    'Analysing your own drawing needs a Gemini API key. Add one with "Add API key", or load a sample to see example output.',
  compatible:
    'The AI service on this server is only available from the computer it runs on. Load a sample to see example output.',
}
